// Integration tests for image upload against the real local storage (the RustFS container):
// an upload comes back, through readImage() (what the image route serves), as a WebP with its thumbnail; bad files are refused.
import sharp from 'sharp'
import { beforeAll, describe, expect, it } from 'vitest'
import { env } from '@/lib/env'
import {
  IMAGE_MAX_BYTES,
  ImageError,
  type ImageErrorReason,
  type ImageSize,
} from '../domain/images'
import { imageExists, imagePath, imageUrl, readImage, saveImage } from './images'
import { ensureBucket } from './storage'

beforeAll(async () => {
  await ensureBucket()
})

/** A solid PNG of the given size. */
function png(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 4, background: '#c0392b' } })
    .png()
    .toBuffer()
}

/** Reads one size of a stored image as the image route serves it, and describes what it got. */
async function download(key: string, size: ImageSize) {
  const image = await readImage(key, size)
  const body = image ? Buffer.from(await new Response(image.body).arrayBuffer()) : null
  const meta = body ? await sharp(body).metadata() : undefined
  return {
    status: image ? 200 : 404,
    contentType: image?.contentType ?? null,
    cacheControl: image?.cacheControl ?? null,
    format: meta?.format,
    width: meta?.width,
    height: meta?.height,
    exif: meta?.exif,
  }
}

/** The reason `saveImage(file)` was refused with. */
async function refusal(file: Blob | Uint8Array): Promise<ImageErrorReason | 'accepted'> {
  try {
    await saveImage(file)
    return 'accepted'
  } catch (error) {
    if (error instanceof ImageError) return error.reason
    throw error
  }
}

describe('saveImage', () => {
  it('stores the image and its thumbnail, both readable back', async () => {
    const saved = await saveImage(new Blob([new Uint8Array(await png(1600, 800))]))
    expect(saved).toMatchObject({ width: 1024, height: 512 })
    expect(saved.key).toMatch(/^images\/[0-9a-f-]{36}$/)

    const full = await download(saved.key, 'full')
    expect(full).toMatchObject({
      status: 200,
      contentType: 'image/webp',
      format: 'webp',
      width: 1024,
      height: 512,
    })
    expect(full.cacheControl).toContain('immutable')

    const thumb = await download(saved.key, 'thumb')
    expect(thumb).toMatchObject({ status: 200, format: 'webp', width: 256, height: 128 })
  })

  it('never enlarges a small image', async () => {
    const saved = await saveImage(await png(120, 60))
    expect(saved).toMatchObject({ width: 120, height: 60 })
    expect(await download(saved.key, 'thumb')).toMatchObject({ width: 120, height: 60 })
  })

  it('removes EXIF data (a phone photo can carry its GPS position)', async () => {
    const jpeg = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#000' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'someone', Artist: 'someone' } })
      .toBuffer()
    expect((await sharp(jpeg).metadata()).exif).toBeDefined()

    const saved = await saveImage(jpeg)
    expect((await download(saved.key, 'full')).exif).toBeUndefined()
  })

  it('gives every upload its own key', async () => {
    const file = await png(10, 10)
    const [a, b] = await Promise.all([saveImage(file), saveImage(file)])
    expect(a.key).not.toBe(b.key)
  })

  it('refuses a file over the size limit before reading it', async () => {
    const big = new Blob([new Uint8Array(IMAGE_MAX_BYTES + 1)])
    expect(await refusal(big)).toBe('too_large')
  })

  it('refuses SVG, HTML, GIF and empty files', async () => {
    const gif = await sharp(await png(10, 10))
      .gif()
      .toBuffer()
    expect(await refusal(gif)).toBe('unsupported_type')
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    expect(await refusal(new Blob([svg], { type: 'image/png' }))).toBe('unsupported_type')
    expect(await refusal(new Blob(['<!doctype html><p>hi']))).toBe('unsupported_type')
    expect(await refusal(new Uint8Array())).toBe('unsupported_type')
  })

  it('refuses a broken image that only looks like a PNG', async () => {
    const broken = (await png(200, 200)).subarray(0, 60)
    expect(await refusal(broken)).toBe('invalid_image')
  })

  it('refuses a picture with more pixels than the limit', async () => {
    // 8000 x 6500 = 52 megapixels, a few KB as PNG.
    const huge = await sharp({
      create: { width: 8000, height: 6500, channels: 3, background: '#fff' },
    })
      .png({ compressionLevel: 9 })
      .toBuffer()
    expect(await refusal(huge)).toBe('invalid_image')
  })
})

describe('imageUrl', () => {
  it('builds the same-site URL of each size (served by src/app/imagens, CSP img-src self)', () => {
    const key = 'images/123e4567-e89b-42d3-a456-426614174000'
    expect(imageUrl(key, 'thumb')).toBe('/imagens/123e4567-e89b-42d3-a456-426614174000/thumb.webp')
    expect(imageUrl(key)).toBe('/imagens/123e4567-e89b-42d3-a456-426614174000/full.webp')
    expect(imageUrl(key)).not.toContain(env.storage.publicUrl)
  })

  it('refuses a key it did not make (no path traversal through a stored value)', () => {
    expect(() => imageUrl('../../secret', 'full')).toThrow(/Invalid image key/)
  })
})

describe('imagePath and readImage (the image route)', () => {
  it('turns the URL segments back into the key and size', () => {
    const id = '123e4567-e89b-42d3-a456-426614174000'
    expect(imagePath(id, 'thumb.webp')).toEqual({ key: `images/${id}`, size: 'thumb' })
    expect(imagePath(id, 'full.webp')).toEqual({ key: `images/${id}`, size: 'full' })
  })

  it.each([
    ['..', 'full.webp'],
    ['123e4567-e89b-42d3-a456-426614174000', 'big.webp'],
    ['123e4567-e89b-42d3-a456-426614174000', 'full.png'],
    ['123E4567-E89B-42D3-A456-426614174000', 'full.webp'],
    ['not-a-uuid', 'thumb.webp'],
  ])('refuses %s/%s', (id, file) => expect(imagePath(id, file)).toBeNull())

  it('serves a stored image with a one-year immutable cache, and nothing for a missing one', async () => {
    const saved = await saveImage(await png(40, 40))
    const image = await readImage(saved.key, 'thumb')
    expect(image).toMatchObject({ contentType: 'image/webp' })
    expect(image!.cacheControl).toBe('public, max-age=31536000, immutable')
    expect(await readImage('images/123e4567-e89b-42d3-a456-426614174000', 'full')).toBeNull()
  })
})

it('imageExists: only for the key of an image that is stored', async () => {
  const { key } = await saveImage(await png(10, 10))
  expect(await imageExists(key)).toBe(true)
  expect(await imageExists('images/123e4567-e89b-42d3-a456-426614174000')).toBe(false)
  expect(await imageExists('chat/123e4567-e89b-42d3-a456-426614174000')).toBe(false)
  expect(await imageExists('../x')).toBe(false)
})
