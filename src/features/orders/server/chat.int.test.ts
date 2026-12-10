// Integration tests of the chat of an order against the real Postgres, through the answers of
// GET and POST /api/orders/<number>/messages: who may read and write, what is accepted, and that nobody
// loses or repeats a message by asking for "everything after the last one I have".
import { asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { messages, orders, rateLimits, sellers, users } from '@/db/schema'
import type { Role, User } from '@/features/auth/domain/account'
import { createCatalogBase, createItem, createSeller, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { whileLocked } from '@/test/race'
import type { ChatMessage } from '../domain/messages'
import { readChat, writeChat } from './chat'
import { orderMessageLimit } from './limits'
import { getMessages, sendMessage } from './messages'
import { transitionOrder } from './transition'

const { current } = vi.hoisted(() => ({ current: { user: null as User | null } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

type Order = typeof orders.$inferSelect
let order: Order
let people: Record<'buyer' | 'seller' | 'owner' | 'stranger' | 'otherSeller', User>

async function person(name: string, role: Role): Promise<User> {
  const { id } = await createBuyer(name)
  const [row] = await db.update(users).set({ role }).where(eq(users.id, id)).returning()
  return row!
}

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
  order = await createOrder(people.buyer.id, await createItem(base), { status: 'paid' })
  current.user = people.buyer
})

const url = (query = '') => `http://localhost:3000/api/orders/${order.number}/messages${query}`

function get(user: User | null, after?: number | string, number = String(order.number)) {
  current.user = user
  return readChat(new Request(url(after === undefined ? '' : `?after=${after}`)), number)
}

/** Sends `body` with a new request key, unless it brings its own or is not an object. */
function post(
  user: User | null,
  body: unknown,
  { headers = {}, number = String(order.number) }: { headers?: object; number?: string } = {},
) {
  current.user = user
  return writeChat(
    new Request(url(), {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers },
      body:
        typeof body === 'string'
          ? body
          : JSON.stringify({ requestKey: crypto.randomUUID(), ...(body as object) }),
    }),
    number,
  )
}

const list = async (response: Response) =>
  ((await response.json()) as { messages: ChatMessage[] }).messages
const texts = async (response: Response) => (await list(response)).map((message) => message.text)
const stored = () => db.select().from(messages).orderBy(asc(messages.id))

describe('who reads and writes', () => {
  it.each(['buyer', 'seller', 'owner'] as const)('the %s does both', async (who) => {
    const answer = await post(people[who], { text: 'Oi!' })
    expect(answer.status).toBe(201)
    const sent = (await answer.json()) as { message: ChatMessage }
    expect(sent.message).toMatchObject({ author: who, mine: true, text: 'Oi!' })

    const read = await get(people[who])
    expect(read.status).toBe(200)
    expect(read.headers.get('cache-control')).toBe('no-store')
    const answered = (await read.json()) as { messages: ChatMessage[]; now: string }
    expect(answered.messages).toEqual([sent.message])
    // The server's clock: the page says "Hoje" and the store's hours by it.
    expect(Math.abs(Date.now() - Date.parse(answered.now))).toBeLessThan(10_000)
    expect(await stored()).toMatchObject([{ author: who, authorId: people[who].id }])
  })

  it.each(['stranger', 'otherSeller'] as const)(
    'a %s gets 403 on GET and POST, and nothing is written',
    async (who) => {
      await post(people.buyer, { text: 'Segredo' })
      const read = await get(people[who])
      const write = await post(people[who], { text: 'Oi' })
      expect([read.status, await read.text()]).toEqual([403, ''])
      expect([write.status, await write.text()]).toEqual([403, ''])
      expect(await stored()).toHaveLength(1)
    },
  )

  it('a visitor gets 401', async () => {
    expect((await get(null)).status).toBe(401)
    expect((await get(null, 'abc')).status).toBe(401)
    expect((await post(null, { text: 'Oi' })).status).toBe(401)
  })

  it.each(['999999', 'abc', '0'])(
    'order %s, which does not exist, answers the same 403',
    async (number) => {
      expect((await get(people.buyer, undefined, number)).status).toBe(403)
      expect((await post(people.buyer, { text: 'Oi' }, { number })).status).toBe(403)
    },
  )

  it('an account that went back to buyer loses the chat of what it sold', async () => {
    expect((await get({ ...people.seller, role: 'buyer' })).status).toBe(403)
  })

  it('a payment without stock is between the buyer and the owner', async () => {
    await db.update(orders).set({ status: 'paid_out_of_stock' }).where(eq(orders.id, order.id))
    expect((await get(people.seller)).status).toBe(403)
    expect((await post(people.seller, { text: 'Oi' })).status).toBe(403)
    expect((await get(people.owner)).status).toBe(200)
  })
})

describe('what is written', () => {
  it('is never sent back with an id or e-mail of anyone', async () => {
    await post(people.buyer, { text: 'Oi' })
    const [message] = await list(await get(people.seller))
    expect(message).toEqual({
      id: expect.any(Number),
      author: 'buyer',
      mine: false,
      text: 'Oi',
      photo: null,
      // Only its author gets the key back.
      requestKey: null,
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/),
    })
  })

  it('keeps HTML as the text it is, and says who wrote only by the session', async () => {
    const text = '<img src=x onerror=alert(1)>'
    await post(people.buyer, { text, author: 'seller', authorId: people.seller.id })
    expect(await stored()).toMatchObject([{ text, author: 'buyer', authorId: people.buyer.id }])
  })

  it.each([
    ['an empty text', { text: '   ' }],
    ['more than 1,000 characters', { text: 'a'.repeat(1001) }],
    ['a text that is not text', { text: ['oi'] }],
    ['no text', {}],
    ['no request key', { text: 'oi', requestKey: undefined }],
    ['a request key that is not a uuid', { text: 'oi', requestKey: '1' }],
    ['null', 'null'],
    ['a body that is not JSON', 'text=oi'],
  ])('400 for %s', async (_name, body) => {
    expect((await post(people.buyer, body)).status).toBe(400)
    expect(await stored()).toEqual([])
  })

  it('413 for a body no message needs, whether or not it says its size', async () => {
    const body = JSON.stringify({ text: 'oi', more: 'a'.repeat(20_000) })
    const headers = { 'content-length': String(body.length) }
    expect((await post(people.buyer, body, { headers })).status).toBe(413)
    expect((await post(people.buyer, body)).status).toBe(413)
    expect(await stored()).toEqual([])
  })

  it('accepts exactly 1,000 characters, counted as the browser counts', async () => {
    expect((await post(people.buyer, { text: '😀'.repeat(500) })).status).toBe(201)
  })
})

describe('a POST from another site', () => {
  it.each([
    ['cross-site', { 'sec-fetch-site': 'cross-site' }],
    ['same-site', { 'sec-fetch-site': 'same-site' }],
  ])('%s gets 403 even with the session of the buyer', async (_name, headers) => {
    expect((await post(people.buyer, { text: 'Oi' }, { headers })).status).toBe(403)
    expect(await stored()).toEqual([])
  })

  it('gets 415 when it is not JSON, the only kind a plain form can send', async () => {
    const headers = { 'content-type': 'text/plain' }
    expect((await post(people.buyer, { text: 'Oi' }, { headers })).status).toBe(415)
    expect(await stored()).toEqual([])
  })
})

describe('the same message sent again', () => {
  const requestKey = '3f8a3a52-58a3-4ad5-9f0c-0a7d3c9f1b11'
  const answered = async (response: Response) =>
    ((await response.json()) as { message: ChatMessage }).message

  it('is one message: the second answer is the first message', async () => {
    const first = await post(people.buyer, { text: 'Oi', requestKey })
    const again = await post(people.buyer, { text: 'Oi', requestKey })
    expect([first.status, again.status]).toEqual([201, 201])
    const message = await answered(first)
    expect(message).toMatchObject({ text: 'Oi', requestKey })
    expect(await answered(again)).toEqual(message)
    expect(await list(await get(people.buyer))).toEqual([message])
  })

  it('is one message when both arrive at the same time, and counts once', async () => {
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => post(people.buyer, { text: 'Oi', requestKey })),
    )
    const ids = await Promise.all(answers.map(async (answer) => (await answered(answer)).id))
    expect(new Set(ids).size).toBe(1)
    expect(await stored()).toHaveLength(1)
    expect(await db.select({ hits: rateLimits.hits }).from(rateLimits)).toEqual([{ hits: 1 }])
  })

  it('is not refused by the limit when the message is already there', async () => {
    const first = await answered(await post(people.buyer, { text: 'Oi', requestKey }))
    for (let sent = 1; sent < 20; sent += 1) await post(people.buyer, { text: `${sent}` })
    expect((await post(people.buyer, { text: 'mais uma' })).status).toBe(429)
    const again = await post(people.buyer, { text: 'Oi', requestKey })
    expect(again.status).toBe(201)
    expect(await answered(again)).toEqual(first)
  })

  it('a message refused by the limit goes later with the same key', async () => {
    for (let sent = 0; sent < 20; sent += 1) await post(people.buyer, { text: `${sent}` })
    expect((await post(people.buyer, { text: 'Oi', requestKey })).status).toBe(429)
    await db.delete(rateLimits)
    expect((await post(people.buyer, { text: 'Oi', requestKey })).status).toBe(201)
  })

  it('the key says nothing about another person or another order', async () => {
    const item = await createItem(await createCatalogBase())
    const other = await createOrder(people.buyer.id, item, { status: 'paid' })
    await post(people.buyer, { text: 'do comprador', requestKey })
    expect((await post(people.seller, { text: 'da vendedora', requestKey })).status).toBe(201)
    const number = String(other.number)
    expect((await post(people.buyer, { text: 'noutro', requestKey }, { number })).status).toBe(201)
    expect((await stored()).map((row) => row.text)).toEqual([
      'do comprador',
      'da vendedora',
      'noutro',
    ])
  })
})

describe('20 messages per minute per person', () => {
  it('the next one gets 429; the other person still writes', async () => {
    expect(orderMessageLimit).toMatchObject({ max: 20, windowSec: 60 })
    for (let sent = 0; sent < 20; sent += 1) {
      expect((await post(people.buyer, { text: `${sent}` })).status).toBe(201)
    }
    expect((await post(people.buyer, { text: 'mais uma' })).status).toBe(429)
    expect(await stored()).toHaveLength(20)
    expect((await post(people.seller, { text: 'Oi' })).status).toBe(201)
  })

  it('a refused text does not count', async () => {
    for (let sent = 0; sent < 25; sent += 1) await post(people.buyer, { text: '' })
    expect((await post(people.buyer, { text: 'Oi' })).status).toBe(201)
  })
})

describe('asking for what is new', () => {
  it('brings only the messages after the one given, with the steps of the order among them', async () => {
    await post(people.buyer, { text: 'um' })
    const [first] = await list(await get(people.buyer))
    await transitionOrder(order.id, 'paid', 'shipped')
    await post(people.seller, { text: 'dois' })

    const after = await list(await get(people.buyer, first!.id))
    expect(after).toMatchObject([
      { author: 'system', mine: false, text: 'Enviado no correio do jogo' },
      { author: 'seller', mine: false, text: 'dois' },
    ])
    expect(await texts(await get(people.buyer, after[1]!.id))).toEqual([])
    expect(await texts(await get(people.buyer, 0))).toHaveLength(3)
  })

  it("never brings another order's messages", async () => {
    const item = await createItem(await createCatalogBase())
    const other = await createOrder(people.buyer.id, item, { status: 'paid' })
    await post(people.buyer, { text: 'do outro' }, { number: String(other.number) })
    expect(await texts(await get(people.buyer))).toEqual([])
  })

  it.each(['-1', 'abc', '1.5', '2026-12-01T00:00:00Z', '99999999999', ''])(
    '400 for after=%s',
    async (after) => {
      expect((await get(people.buyer, after)).status).toBe(400)
    },
  )

  it('does not lose messages with the same time', async () => {
    const createdAt = new Date('2026-12-01T12:00:00Z')
    const row = {
      orderId: order.id,
      author: 'buyer' as const,
      authorId: people.buyer.id,
      createdAt,
    }
    await db.insert(messages).values([
      { ...row, text: 'a' },
      { ...row, text: 'b' },
      { ...row, text: 'c' },
    ])
    const [a] = await list(await get(people.buyer))
    expect(await texts(await get(people.buyer, a!.id))).toEqual(['b', 'c'])
  })

  it('does not lose a message that commits late: the later one waits for it', async () => {
    // The step of the order is written but not yet visible when the seller sends a message.
    const [answer] = await whileLocked(
      async (step) => {
        await step.query(`UPDATE orders SET nick = nick WHERE id = $1`, [order.id])
        await step.query(
          `INSERT INTO messages (order_id, author, text) VALUES ($1, 'system', 'primeiro')`,
          [order.id],
        )
      },
      [() => post(people.seller, { text: 'segundo' })],
      // Nobody sees the second before the first.
      async () => expect(await texts(await get(people.buyer))).toEqual([]),
    )
    expect(answer!.status).toBe(201)
    expect(await texts(await get(people.buyer))).toEqual(['primeiro', 'segundo'])
  })

  it('brings each message once to whoever polls while many write at the same time', async () => {
    // Not through the routes: the person of each call would depend on the shared `current`.
    const seen: number[] = []
    const poll = async () => {
      const fresh = await getMessages(people.buyer, order.number, seen.at(-1) ?? 0)
      seen.push(...fresh.map((message) => message.id))
    }
    const writes = Array.from({ length: 30 }, (_, index) =>
      sendMessage(index % 2 ? people.buyer : people.seller, order.number, {
        text: `${index}`,
        requestKey: crypto.randomUUID(),
      }),
    )
    let writing = true
    const done = Promise.all(writes).finally(() => (writing = false))
    while (writing) await poll()
    await done
    await poll()
    expect(seen).toEqual((await stored()).map((message) => message.id))
    expect(seen).toHaveLength(30)
  })
})
