// Integration tests of the photos of the order chat against the real Postgres and storage, through the
// answers of /api/orders/<number>/photos: who may send and open one, what is accepted as a photo, that the
// same key is one message with one photo, and that no file is left behind.
import { eq, sql } from 'drizzle-orm'
import sharp from 'sharp'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getPublicImage } from '@/app/imagens/[id]/[file]/route'
import { db } from '@/db/client'
import { messages, orders, rateLimits, sellers, users } from '@/db/schema'
import type { Role, User } from '@/features/auth/domain/account'
import { CHAT_PHOTO_MAX_BYTES } from '@/features/media/domain/chat-photos'
import { env } from '@/lib/env'
import { createCatalogBase, createItem, createSeller, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { race } from '@/test/race'
import { ensureTestBucket, storedObjects } from '@/test/storage'
import type { ChatMessage } from '../domain/messages'
import { readChat, readPhoto, writePhoto } from './chat'

const { current } = vi.hoisted(() => ({ current: { user: null as User | null } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

type Order = typeof orders.$inferSelect
let order: Order
let otherOrder: Order
let people: Record<'buyer' | 'seller' | 'owner' | 'stranger' | 'otherSeller', User>
/** A screenshot, as the browser pastes it. */
let print: Buffer
/** The chat photos in the bucket before the test. */
let before: string[]

async function person(name: string, role: Role): Promise<User> {
  const { id } = await createBuyer(name)
  const [row] = await db.update(users).set({ role }).where(eq(users.id, id)).returning()
  return row!
}

beforeAll(async () => {
  await ensureTestBucket()
  print = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#274' } })
    .png()
    .toBuffer()
})

beforeEach(async () => {
  await resetCatalog()
  await db.delete(rateLimits)
  const base = await createCatalogBase()
  people = {
    buyer: await person('Rafa_OB', 'buyer'),
    seller: await person('Lumi', 'seller'),
    owner: await person('Bel', 'owner'),
    stranger: await person('Bia', 'buyer'),
    otherSeller: await person('Lia', 'seller'),
  }
  await db.update(sellers).set({ userId: people.seller.id }).where(eq(sellers.id, base.seller.id))
  const other = await createSeller('Lia')
  await db.update(sellers).set({ userId: people.otherSeller.id }).where(eq(sellers.id, other.id))
  const item = await createItem(base)
  order = await createOrder(people.buyer.id, item, { status: 'paid' })
  otherOrder = await createOrder(people.stranger.id, item, { status: 'paid' })
  before = await storedObjects('chat/')
})

type Sending = {
  photo?: Buffer | string | null
  text?: string
  key?: string
  headers?: Record<string, string>
  number?: string
}

/** Sends a photo with a new key, as the page does. */
async function post(user: User | null, sending: Sending = {}) {
  const { photo = print, text = '', key = crypto.randomUUID(), headers = {}, number } = sending
  const form = new FormData()
  form.set('text', text)
  if (typeof photo === 'string') form.set('photo', photo)
  else if (photo) form.set('photo', new File([new Uint8Array(photo)], 'print.png'))
  const request = new Request('http://localhost:3000/api/orders/1/photos', {
    method: 'POST',
    headers: { 'sec-fetch-site': 'same-origin', 'idempotency-key': key, ...headers },
    body: form,
  })
  current.user = user
  return writePhoto(request, number ?? String(order.number))
}

async function sent(answer: Response): Promise<ChatMessage> {
  expect(answer.status).toBe(201)
  return ((await answer.json()) as { message: ChatMessage }).message
}

/** Opens an address of a photo, as the browser does. */
function open(user: User | null, address: string, headers: Record<string, string> = {}) {
  const [, , , number, , id, size] = address.split('/')
  current.user = user
  return readPhoto(new Request(`http://localhost:3000${address}`, { headers }), {
    number: number!,
    id: id!,
    size: size!,
  })
}

const stored = () => db.select().from(messages).orderBy(messages.id)
const left = async () => (await storedObjects('chat/')).filter((key) => !before.includes(key))
const picture = async (answer: Response) => sharp(Buffer.from(await answer.arrayBuffer()))

describe('who sends and opens a photo', () => {
  it.each(['buyer', 'seller', 'owner'] as const)('the %s does both', async (who) => {
    const message = await sent(await post(people[who], { text: ' Não chegou ' }))
    expect(message).toMatchObject({
      author: who,
      mine: true,
      text: 'Não chegou',
      photo: { width: 1200, height: 800 },
    })
    current.user = people.seller
    const chat = await readChat(new Request('http://localhost:3000'), String(order.number))
    const { messages: read } = (await chat.json()) as { messages: ChatMessage[] }
    expect(read.map(({ photo }) => photo)).toEqual([message.photo])

    for (const reader of ['buyer', 'seller', 'owner'] as const) {
      const answer = await open(people[reader], message.photo!.full)
      expect(answer.status).toBe(200)
      expect(answer.headers.get('content-type')).toBe('image/webp')
      // The browser asks each time; nobody between it and the site keeps the photo.
      expect(answer.headers.get('cache-control')).toBe('private, no-cache')
      expect(await (await picture(answer)).metadata()).toMatchObject({ width: 1200, height: 800 })
    }
  })

  it.each(['stranger', 'otherSeller'] as const)(
    'a %s gets 403 and an empty answer',
    async (who) => {
      const { photo } = await sent(await post(people.buyer))
      const answers = [
        await post(people[who]),
        await open(people[who], photo!.full),
        await open(people[who], photo!.thumb),
        // Not even with what a browser that opened it before would send.
        await open(people[who], photo!.full, {
          'if-none-match': (await open(people.buyer, photo!.full)).headers.get('etag')!,
        }),
      ]
      for (const answer of answers) expect([answer.status, await answer.text()]).toEqual([403, ''])
      expect(await stored()).toHaveLength(1)
      expect(await left()).toHaveLength(2)
    },
  )

  it('a visitor gets 401', async () => {
    const { photo } = await sent(await post(people.buyer))
    expect((await open(null, photo!.full)).status).toBe(401)
    expect((await open(null, photo!.thumb)).status).toBe(401)
    expect((await post(null)).status).toBe(401)
  })

  it('who loses the order loses its photos', async () => {
    const { photo } = await sent(await post(people.buyer))
    await db.update(orders).set({ status: 'paid_out_of_stock' }).where(eq(orders.id, order.id))
    expect((await open(people.seller, photo!.full)).status).toBe(403)
    expect((await open(people.owner, photo!.full)).status).toBe(200)
  })

  it('a photo of another order does not open through an order of mine', async () => {
    const { id, photo } = await sent(await post(people.buyer))
    const mine = `/api/orders/${otherOrder.number}/photos/${id}/full`
    expect((await open(people.stranger, mine)).status).toBe(404)
    expect((await open(people.stranger, photo!.full)).status).toBe(403)
  })

  it.each(['1/full', 'abc/full', '0/full'])('404 for %s, which is no photo', async (path) => {
    const address = `/api/orders/${order.number}/photos/${path}`
    expect((await open(people.buyer, address)).status).toBe(404)
  })

  it('404 for a size that does not exist', async () => {
    const { photo } = await sent(await post(people.buyer))
    for (const size of ['big', 'toString', 'full.webp']) {
      expect((await open(people.buyer, photo!.full.replace('full', size))).status).toBe(404)
    }
  })

  it('answers 304 to a browser that has it, after asking who it is', async () => {
    const { photo } = await sent(await post(people.buyer))
    const etag = (await open(people.buyer, photo!.thumb)).headers.get('etag')!
    const again = await open(people.buyer, photo!.thumb, { 'if-none-match': etag })
    expect([again.status, await again.text()]).toEqual([304, ''])
    expect((await open(people.buyer, photo!.full, { 'if-none-match': etag })).status).toBe(200)
  })
})

describe('the storage', () => {
  it('the public route of the item images does not serve a chat photo, even by its key', async () => {
    await sent(await post(people.buyer))
    const photoKey = (await stored())[0]!.photoKey!
    const id = photoKey.replace('chat/', '')
    const ids = [id, photoKey, `../${photoKey}`, `..%2Fchat%2F${id}`]
    for (const name of ids) {
      for (const file of ['full.webp', 'thumb.webp', 'full']) {
        const params = Promise.resolve({ id: name, file })
        const answer = await getPublicImage(new Request('http://localhost:3000'), { params })
        expect(answer.status, `${name}/${file}`).toBe(404)
      }
    }
  })

  it('does not give a chat photo to who asks it directly, without a login', async () => {
    await sent(await post(people.buyer))
    const [object] = await left()
    const answer = await fetch(`${env.storage.endpoint}/${env.storage.bucket}/${object}`)
    expect(answer.status).toBe(403)
  })

  it('never sends the key to the browser', async () => {
    const answer = await post(people.buyer)
    const photoKey = (await stored())[0]!.photoKey!
    expect(photoKey).toMatch(/^chat\/[0-9a-f-]{36}$/)
    expect(await answer.text()).not.toContain(photoKey.replace('chat/', ''))
  })
})

describe('what is accepted as a photo', () => {
  const refused = async (sending: Sending, status: number) => {
    expect((await post(people.buyer, sending)).status).toBe(status)
    expect(await stored()).toEqual([])
    expect(await left()).toEqual([])
  }

  it.each(['jpeg', 'png', 'webp'] as const)('a %s, with or without text', async (format) => {
    const photo = await sharp(print).toFormat(format).toBuffer()
    expect(await sent(await post(people.buyer, { photo }))).toMatchObject({ text: '' })
    expect(await sent(await post(people.buyer, { photo, text: 'oi' }))).toMatchObject({
      text: 'oi',
    })
  })

  it.each([
    ['a page', '<!doctype html><script>alert(1)</script>'],
    ['an SVG', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'],
    ['a PDF', '%PDF-1.7\n'],
    ['an empty file', ''],
  ])('415 for %s that calls itself print.png', async (_name, content) => {
    await refused({ photo: Buffer.from(content) }, 415)
  })

  it('415 for a GIF', async () => {
    await refused({ photo: await sharp(print).gif().toBuffer() }, 415)
  })

  it('422 for a file that only starts like a photo, or is cut in the middle', async () => {
    await refused({ photo: Buffer.concat([print.subarray(0, 8), Buffer.from('not a photo')]) }, 422)
    const noise = { type: 'gaussian', mean: 128, sigma: 60 } as const
    const photo = await sharp({
      create: { width: 400, height: 400, channels: 3, background: '#fff', noise },
    })
      .png()
      .toBuffer()
    await refused({ photo: photo.subarray(0, photo.length / 2) }, 422)
  })

  it('422 for more pixels than a phone takes', async () => {
    const photo = await sharp({
      create: { width: 10_000, height: 5_001, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer()
    await refused({ photo }, 422)
  })

  it('413 for a file over the limit, whether or not it says its size', async () => {
    const photo = Buffer.concat([print, Buffer.alloc(CHAT_PHOTO_MAX_BYTES)])
    await refused({ photo }, 413)
    await refused({ photo: Buffer.concat([photo, photo]) }, 413)
    await refused({ headers: { 'content-length': String(CHAT_PHOTO_MAX_BYTES * 2) } }, 413)
  })

  it.each([
    ['no photo', { photo: null }],
    ['a photo that is a text', { photo: 'print.png' }],
    ['a text over 1,000 characters', { text: 'a'.repeat(1001) }],
    ['a key that is not a uuid', { key: '1' }],
  ])('400 for %s', async (_name, sending) => {
    await refused(sending, 400)
  })

  it('403 from another site, 415 for what is not a form', async () => {
    await refused({ headers: { 'sec-fetch-site': 'cross-site' } }, 403)
    await refused({ headers: { 'content-type': 'image/png' } }, 415)
  })

  it('drops the place where it was taken, and turns it the right way up', async () => {
    const photo = await sharp(print)
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '22/1 54/1 0/1' } })
      .withMetadata({ orientation: 6 })
      .toBuffer()
    expect((await sharp(photo).metadata()).exif).toBeDefined()
    const message = await sent(await post(people.buyer, { photo }))
    expect(message.photo).toMatchObject({ width: 800, height: 1200 })
    for (const address of [message.photo!.full, message.photo!.thumb]) {
      const { exif, orientation } = await (
        await picture(await open(people.buyer, address))
      ).metadata()
      expect([exif, orientation]).toEqual([undefined, undefined])
    }
  })

  it('makes a big one smaller, and the one of the conversation much smaller', async () => {
    const photo = await sharp({
      create: { width: 3840, height: 2160, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer()
    const message = await sent(await post(people.buyer, { photo }))
    expect(message.photo).toMatchObject({ width: 3399, height: 1912 })
    const thumb = await (await picture(await open(people.buyer, message.photo!.thumb))).metadata()
    expect(thumb.width * thumb.height).toBeLessThanOrEqual(400_000)
    expect(thumb.width).toBeGreaterThan(800)
  })

  it('puts a transparent one on white, so dark text stays readable in the dark theme', async () => {
    const photo = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer()
    const message = await sent(await post(people.buyer, { photo }))
    const { channels } = await (
      await picture(await open(people.buyer, message.photo!.full))
    ).stats()
    expect(channels.map(({ min }) => min)).toEqual([255, 255, 255])
  })
})

describe('the same photo sent again', () => {
  const key = '3f8a3a52-58a3-4ad5-9f0c-0a7d3c9f1b11'

  it('is one message with one photo, and counts once', async () => {
    const first = await sent(await post(people.buyer, { key }))
    const other = await sharp(print).negate().png().toBuffer()
    expect(await sent(await post(people.buyer, { key, photo: other, text: 'x' }))).toEqual(first)
    expect(await stored()).toHaveLength(1)
    expect(await left()).toHaveLength(2)
    expect(await db.select({ hits: rateLimits.hits }).from(rateLimits)).toEqual([{ hits: 1 }])
  })

  it('is one message with one photo when all arrive at the same time', async () => {
    const answers = await race(
      'orders',
      [order.id],
      Array.from({ length: 4 }, () => () => post(people.buyer, { key })),
    )
    const all = await Promise.all(answers.map(sent))
    for (const message of all) expect(message).toEqual(all[0])
    const [row, ...more] = await stored()
    expect(more).toEqual([])
    // The photo that stayed is the one of the message.
    expect((await left()).sort()).toEqual([
      `${row!.photoKey}/full.webp`,
      `${row!.photoKey}/thumb.webp`,
    ])
    expect((await open(people.seller, all[0]!.photo!.full)).status).toBe(200)
  })

  it('goes after a failure, which leaves no file behind', async () => {
    await db.execute(sql`ALTER TABLE messages ADD CONSTRAINT broken CHECK (photo_key IS NULL)`)
    try {
      await expect(post(people.buyer, { key })).rejects.toThrow()
    } finally {
      await db.execute(sql`ALTER TABLE messages DROP CONSTRAINT broken`)
    }
    expect(await stored()).toEqual([])
    expect(await left()).toEqual([])
    await sent(await post(people.buyer, { key }))
    expect(await stored()).toHaveLength(1)
    expect(await left()).toHaveLength(2)
  })
})

describe('the limit of photos', () => {
  it('429 after 20 in ten minutes, also counting the refused ones, without stopping texts', async () => {
    const photo = Buffer.from('not a photo')
    for (let tried = 0; tried < 20; tried += 1) {
      expect((await post(people.buyer, { photo })).status).toBe(415)
    }
    expect((await post(people.buyer)).status).toBe(429)
    expect(await db.select({ key: rateLimits.key }).from(rateLimits)).toEqual([
      { key: `order-photo:${people.buyer.id}` },
    ])
    expect((await post(people.seller)).status).toBe(201)
  })
})
