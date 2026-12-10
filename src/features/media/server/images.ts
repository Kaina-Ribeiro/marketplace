import 'server-only'

// Item images: the only way into the storage for the rest of the code. saveImage() checks the
// file, re-encodes it as WebP in two sizes with sharp (which also drops EXIF data such as a
// phone's GPS position, and any payload hidden in the original file), and stores both under a
// key it generates. imageUrl() turns a stored key into the same-site URL of one size, and
// readImage() streams it from the storage for the image route (src/app/imagens).
import {
  IMAGE_MAX_BYTES,
  IMAGE_MAX_PIXELS,
  IMAGE_SIZES,
  ImageError,
  imageObjectKey,
  isImageKey,
  newImageKey,
  sniffImageFormat,
  type ImageSize,
} from '../domain/images'
import { inTurn } from './in-turn'
import { ensureBucket, getObject, objectExists, putObject } from './storage'

/**
 * Creates the image bucket when it is missing. Safe to run again. Called by the demo seed, so a
 * fresh staging (whose RustFS starts empty) gets its bucket on the first boot.
 */
export async function ensureImageBucket(): Promise<void> {
  await ensureBucket()
}

/** A stored image: its key (saved in `items.imageKey`) and the size of its `full` version. */
export type SavedImage = { key: string; width: number; height: number }

/** Keys never change content (every upload gets a new key), so browsers may keep them a year. */
const IMMUTABLE = 'public, max-age=31536000, immutable'

/** A picture that takes longer than this to open was made to take long. */
const RENDER_SECONDS = 20

/** Resizes `input` to fit `size` (never enlarging) and encodes it as WebP. */
function render(sharp: typeof import('sharp').default, input: Buffer, size: ImageSize) {
  const longest = IMAGE_SIZES[size]
  return (
    sharp(input, { limitInputPixels: IMAGE_MAX_PIXELS, failOn: 'error' })
      .timeout({ seconds: RENDER_SECONDS })
      // Apply the camera's orientation before EXIF is dropped, so photos are not sideways.
      .rotate()
      .resize({ width: longest, height: longest, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true })
  )
}

/**
 * Stores an uploaded image with its thumbnail and returns its key.
 *
 * Accepts JPEG, PNG and WebP up to 12 MB and 50 megapixels, recognised by
 * their bytes. Throws `ImageError` with `too_large`, `unsupported_type` or `invalid_image`.
 * Callers must check who is uploading first (docs/ARCHITECTURE.md, server action checklist).
 */
export async function saveImage(file: Blob | Uint8Array): Promise<SavedImage> {
  const byteLength = file instanceof Blob ? file.size : file.byteLength
  if (byteLength > IMAGE_MAX_BYTES) {
    throw new ImageError('too_large', `Image is larger than ${IMAGE_MAX_BYTES} bytes`)
  }
  const input = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : Buffer.from(file)
  // Only files that start like an accepted format ever reach sharp (it would parse SVG too).
  const format = sniffImageFormat(input)
  if (!format || format === 'gif') {
    throw new ImageError('unsupported_type', 'Only JPEG, PNG and WebP images are accepted')
  }
  // Loaded only when an image is saved: pages that just link images (imageUrl) never load sharp.
  const { default: sharp } = await import('sharp')
  const { full, thumb } = await inTurn(async () => ({
    full: await render(sharp, input, 'full'),
    thumb: await render(sharp, input, 'thumb'),
  })).catch((error: Error) => {
    throw new ImageError('invalid_image', `Image could not be read: ${error.message}`)
  })

  const key = newImageKey()
  await Promise.all([
    putObject(imageObjectKey(key, 'full'), full.data, 'image/webp', IMMUTABLE),
    putObject(imageObjectKey(key, 'thumb'), thumb.data, 'image/webp', IMMUTABLE),
  ])
  return { key, width: full.info.width, height: full.info.height }
}

/**
 * URL of one size of a stored image, on this site: `/imagens/<id>/<size>.webp`, served by
 * src/app/imagens/[id]/[file]/route.ts through readImage(). Serving images from the site's own
 * origin keeps the Content Security Policy at `img-src 'self'` (task 1.5) and lets the bucket
 * stay private. Throws on a key saveImage() did not make.
 */
export function imageUrl(key: string, size: ImageSize = 'full'): string {
  const objectKey = imageObjectKey(key, size) // validates the key
  return `/imagens/${objectKey.slice('images/'.length)}`
}

/** One image as the image route sends it. */
export type ServedImage = {
  body: ReadableStream<Uint8Array>
  contentType: string
  cacheControl: string
}

const SIZE_FILES: Record<string, ImageSize> = { 'full.webp': 'full', 'thumb.webp': 'thumb' }

/**
 * The key and size named by the image route's URL segments (`<id>` and `<size>.webp`), or null
 * when they are not exactly what imageUrl() makes.
 */
export function imagePath(id: string, file: string): { key: string; size: ImageSize } | null {
  const key = `images/${id}`
  const size = SIZE_FILES[file]
  if (!size || !isImageKey(key)) return null
  return { key, size }
}

/** Reads one size of a stored image for the image route, or null when it does not exist. */
export async function readImage(key: string, size: ImageSize): Promise<ServedImage | null> {
  const object = await getObject(imageObjectKey(key, size))
  if (!object) return null
  return { body: object.body, contentType: 'image/webp', cacheControl: IMMUTABLE }
}

/** `true` for the key of an image the storage has. The key may come from a form: any text is accepted. */
export async function imageExists(key: string): Promise<boolean> {
  return isImageKey(key) && (await objectExists(imageObjectKey(key, 'thumb')))
}
