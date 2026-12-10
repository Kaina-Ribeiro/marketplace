// Integration tests of what the seller is told on Discord, against the real Postgres: once when the order
// became paid, and once more for each nick corrected after that (fixNick). Always after everybody can see
// the change, and a Discord that fails changes nothing.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { orders } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { env } from '@/lib/env'
import { createCatalogBase, createItem, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { race, whileLocked } from '@/test/race'
import type { OrderStatus } from '../domain/order-status'
import { fixNick } from './manage'
import { payOrder } from './pay'
import { renewsKeptPages } from '@/test/kept-pages'

let discord: Server
/** What the fake Discord received, with the state and nick the order had for everybody else at that moment. */
let notices: { body: string; status: OrderStatus; nick: string }[]
let answers: boolean
let id: number
let number: number

const savedOrder = async () => (await db.select().from(orders).where(eq(orders.id, id)))[0]!
const statusOf = async () => (await savedOrder()).status

async function newOrder(status: OrderStatus) {
  const buyer = await createBuyer()
  const item = await createItem(await createCatalogBase(), { name: 'Espada do Trovão' })
  ;({ id, number } = await createOrder(buyer.id, item, { status, quantity: 2, nick: 'Rafa_OB' }))
  return buyer
}

beforeEach(async () => {
  await resetCatalog()
  notices = []
  answers = true
  vi.spyOn(console, 'error').mockImplementation(() => {})
  discord = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const { status, nick } = await savedOrder()
    notices.push({ body, status, nick })
    if (answers) response.writeHead(204).end()
  })
  await new Promise<void>((resolve) => discord.listen(0, '127.0.0.1', resolve))
  env.orderWebhookUrl = `http://127.0.0.1:${(discord.address() as AddressInfo).port}/hook`
})

afterEach(() => {
  env.orderWebhookUrl = null
  vi.restoreAllMocks()
  discord.closeAllConnections()
  discord.close()
})

it("renews the store's kept pages once, when the order is paid", async () => {
  await newOrder('awaiting_payment')
  expect(await renewsKeptPages(() => payOrder(id))).toBe(true)
  expect(await renewsKeptPages(() => payOrder(id))).toBe(false)
  // The notice goes after the commit: it arrives before the next test empties the tables.
  await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
})

it('pays the order and tells the seller, when the order is already paid for everybody', async () => {
  const buyer = await newOrder('awaiting_payment')
  expect(await payOrder(id, { providerPaymentId: 'mp-1' })).toBe(true)
  expect(await statusOf()).toBe('paid')
  await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
  expect(notices[0]!.status).toBe('paid')
  expect(notices[0]!.body).toContain('2 × Espada do Trovão')
  expect(notices[0]!.body).not.toContain(buyer.email)
})

it('tells the seller once when the same payment arrives several times at once', async () => {
  await newOrder('awaiting_payment')
  const paid = await race(
    'orders',
    [id],
    Array(4).fill(() => payOrder(id)),
  )
  expect(paid.filter(Boolean)).toHaveLength(1)
  await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
  expect(await payOrder(id)).toBe(false)
  // Time for a second notice, if there were one, to arrive.
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(notices).toHaveLength(1)
})

it('tells the nick the owner corrected while the payment arrived', async () => {
  await newOrder('awaiting_payment')
  await whileLocked(
    (holder) => holder.query(`UPDATE orders SET nick = 'Certo' WHERE id = $1`, [id]),
    [() => payOrder(id)],
  )
  await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
  expect(notices[0]!.body).toContain('**Certo**')
})

it.each(['expired', 'shipped', 'cancelled'] as const)(
  'does nothing with an order that is %s',
  async (status) => {
    await newOrder(status)
    expect(await payOrder(id)).toBe(false)
    expect(await statusOf()).toBe(status)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(notices).toEqual([])
  },
)

it('answers false for an order that does not exist', async () => {
  await newOrder('awaiting_payment')
  expect(await payOrder(id + 1)).toBe(false)
})

it('with Discord down the order is still paid', async () => {
  await newOrder('awaiting_payment')
  discord.closeAllConnections()
  await new Promise((resolve) => discord.close(resolve))
  expect(await payOrder(id)).toBe(true)
  expect(await statusOf()).toBe('paid')
  await expect.poll(() => vi.mocked(console.error).mock.calls, { timeout: 10_000 }).toHaveLength(1)
})

it('does not wait for a Discord that never answers', async () => {
  await newOrder('awaiting_payment')
  answers = false
  expect(await payOrder(id)).toBe(true)
  expect(await statusOf()).toBe('paid')
  await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
  // The notice is still waiting; the payment is not.
  expect(console.error).not.toHaveBeenCalled()
  discord.closeAllConnections()
  await expect.poll(() => vi.mocked(console.error).mock.calls, { timeout: 10_000 }).toHaveLength(1)
})

describe('a nick corrected after the payment', () => {
  const correct = async (nick: string) =>
    fixNick({ ...(await createBuyer()), role: 'owner' } as User, number, nick)
  /** Time for a notice that should not exist to arrive. */
  const wait = () => new Promise((resolve) => setTimeout(resolve, 300))

  it('tells the seller the new one, when it is already there for everybody', async () => {
    await newOrder('paid')
    expect(await correct('Rafa2')).toBe('done')
    await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
    expect(notices[0]!.nick).toBe('Rafa2')
    const notice = JSON.parse(notices[0]!.body)
    expect(notice.content).toBe(`✏️ Nick corrigido no pedido ${number}: agora é Rafa2`)
    expect(notice.embeds[0].description).toContain('dizia Rafa\\_OB.')
  })

  it('tells once when the same correction arrives several times at once', async () => {
    await newOrder('paid')
    const results = await race(
      'orders',
      [id],
      Array(3).fill(() => correct('Rafa2')),
    )
    expect(results).toEqual(['done', 'done', 'done'])
    await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
    await wait()
    expect(notices).toHaveLength(1)
  })

  it('tells nothing when the nick is the same', async () => {
    await newOrder('paid')
    expect(await correct('Rafa_OB')).toBe('done')
    await wait()
    expect(notices).toEqual([])
  })

  it('tells nothing before the payment: the first notice will have the right one', async () => {
    await newOrder('awaiting_payment')
    expect(await correct('Rafa2')).toBe('done')
    await wait()
    expect(notices).toEqual([])
  })

  it('changes and tells nothing once the order was sent', async () => {
    await newOrder('shipped')
    expect(await correct('Rafa2')).toBe('refused')
    expect((await savedOrder()).nick).toBe('Rafa_OB')
    await wait()
    expect(notices).toEqual([])
  })

  it('is corrected all the same without the webhook', async () => {
    await newOrder('paid')
    env.orderWebhookUrl = null
    expect(await correct('Rafa2')).toBe('done')
    expect((await savedOrder()).nick).toBe('Rafa2')
    await wait()
    expect(console.error).not.toHaveBeenCalled()
  })

  it('is corrected all the same with Discord down', async () => {
    await newOrder('paid')
    discord.closeAllConnections()
    await new Promise((resolve) => discord.close(resolve))
    expect(await correct('Rafa2')).toBe('done')
    expect((await savedOrder()).nick).toBe('Rafa2')
    await expect
      .poll(() => vi.mocked(console.error).mock.calls, { timeout: 10_000 })
      .toHaveLength(1)
  })

  it('does not wait for a Discord that never answers', async () => {
    await newOrder('paid')
    answers = false
    expect(await correct('Rafa2')).toBe('done')
    await expect.poll(() => notices, { timeout: 10_000 }).toHaveLength(1)
    expect(console.error).not.toHaveBeenCalled()
  })
})
