// Integration tests of POST /api/items/photos against the real storage: who may send the photo of an item,
// and what is accepted as one.
import sharp from 'sharp'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/items/photos/route'
import { db } from '@/db/client'
import { rateLimits } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { IMAGE_MAX_BYTES } from '@/features/media/domain/images'
import { imageExists } from '@/features/media/server/images'
import { createPerson } from '@/test/panel'
import { ensureTestBucket } from '@/test/storage'
import { itemPhotoLimit } from './limits'

const { current } = vi.hoisted(() => ({ current: { user: null as User | null } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

let photo: Buffer
beforeAll(async () => {
  await ensureTestBucket()
  const picture = sharp({ create: { width: 900, height: 600, channels: 3, background: '#274' } })
  photo = await picture.jpeg().toBuffer()
})
beforeEach(async () => {
  await db.delete(rateLimits)
  current.user = await createPerson('Lumi', 'seller')
})

const send = (body: Buffer | string, headers: Record<string, string> = {}) =>
  POST(
    new Request('http://localhost:3000/api/items/photos', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin', ...headers },
      body: typeof body === 'string' ? body : new Uint8Array(body),
    }),
  )

it('stores the photo and answers its key, for the form, and its addresses, for the preview', async () => {
  const response = await send(photo)
  expect(response.status).toBe(201)
  const { key, thumb, full } = await response.json()
  expect(await imageExists(key)).toBe(true)
  expect(thumb).toBe(`/imagens/${key.slice('images/'.length)}/thumb.webp`)
  expect(full).toBe(`/imagens/${key.slice('images/'.length)}/full.webp`)
})

it('is for the seller and the owner, on this site', async () => {
  current.user = await createPerson('Bel', 'owner')
  expect((await send(photo)).status).toBe(201)
  current.user = await createPerson('Rafa_OB', 'buyer')
  expect((await send(photo)).status).toBe(403)
  current.user = null
  expect((await send(photo)).status).toBe(401)
  current.user = await createPerson('Lia', 'seller')
  expect((await send(photo, { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
})

it('says why a file is not a photo', async () => {
  const gif = await sharp(photo).gif().toBuffer()
  const answers = [
    [Buffer.alloc(IMAGE_MAX_BYTES + 1), 413],
    ['<svg xmlns="http://www.w3.org/2000/svg"/>', 415],
    [gif, 415],
    ['', 415],
    [photo.subarray(0, 200), 422],
  ] as const
  for (const [body, status] of answers) {
    expect((await send(body, { 'content-type': 'image/png' })).status).toBe(status)
  }
})

it('refuses too many in a short time', async () => {
  await db.insert(rateLimits).values({
    key: `${itemPhotoLimit.name}:${current.user!.id}`,
    hits: itemPhotoLimit.max,
    resetAt: new Date(Date.now() + 60_000),
  })
  expect((await send(photo)).status).toBe(429)
})
