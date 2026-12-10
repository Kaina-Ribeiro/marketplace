// Integration tests of createOrder against the real Postgres: what it writes, what it refuses, and
// the races that could sell a unit twice or lose one.
import { randomUUID } from 'node:crypto'
import { and, asc, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { items, lastNicks, orders, settings, users } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import {
  createCatalogBase,
  createItem,
  createKit,
  resetCatalog,
  type CatalogBase,
} from '@/test/catalog'
import { createBuyer, createOrder as insertOrder } from '@/test/orders'
import { renewsKeptPages } from '@/test/kept-pages'
import { race } from '@/test/race'
import { createOrder, MAX_UNPAID_ORDERS, type OrderRequest } from './create-order'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

let base: CatalogBase
let buyer: User

beforeEach(async () => {
  await resetCatalog()
  await db.delete(settings)
  await db.insert(settings).values({ ...demoSettings, termsVersion: 3 })
  base = await createCatalogBase()
  buyer = await createBuyer()
})

const request = (slug: string, values: Partial<OrderRequest> = {}): OrderRequest => ({
  slug,
  quantity: 1,
  nick: 'Rafa_OB',
  termsVersion: 3,
  checkoutKey: randomUUID(),
  ...values,
})

const allOrders = () => db.select().from(orders).orderBy(asc(orders.id))

/** The orders of `who` waiting for the Pix are long gone: expired two days ago, out of every count. */
const longExpired = (who: User) =>
  db
    .update(orders)
    .set({ status: 'expired', expiresAt: sql`now() - interval '2 days'` })
    .where(and(eq(orders.buyerId, who.id), eq(orders.status, 'awaiting_payment')))
const stockOf = async (id: number) =>
  (await db.select({ stock: items.stock }).from(items).where(eq(items.id, id)))[0]!.stock

/** A kit of three pieces with these stocks. */
async function kitOf(...stocks: [number, number, number]) {
  const pieces = []
  for (const stock of stocks) pieces.push(await createItem(base, { stock }))
  const roles = ['outfit', 'hat', 'weapon'] as const
  const kit = await createKit(
    base,
    pieces.map((piece, index) => ({ id: piece.id, role: roles[index]! })),
    { priceCents: 6999 },
  )
  return { kit, pieces }
}

it('an account deactivated a moment ago buys nothing', async () => {
  const item = await createItem(base, { stock: 3 })
  await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, buyer.id))
  await expect(createOrder(buyer, request(item.slug))).rejects.toMatchObject({ status: 401 })
  expect(await allOrders()).toEqual([])
  expect(await stockOf(item.id)).toBe(3)
})

describe('a purchase', () => {
  it("renews the store's kept pages, which show the stock it took; a refusal does not", async () => {
    const soldOut = await createItem(base, { stock: 0 })
    expect(await renewsKeptPages(() => createOrder(buyer, request(soldOut.slug)))).toBe(false)
    const item = await createItem(base, { stock: 1 })
    expect(await renewsKeptPages(() => createOrder(buyer, request(item.slug)))).toBe(true)
  })

  it('takes the stock and copies the item of the database into the order', async () => {
    const item = await createItem(base, {
      priceCents: 1800,
      stock: 3,
      name: 'Pérola',
      imageKey: 'p',
    })
    const before = Date.now()
    const result = await createOrder(buyer, request(item.slug, { quantity: 2 }))

    const [order] = await allOrders()
    expect(result).toEqual({ number: order!.number })
    expect(order).toMatchObject({
      buyerId: buyer.id,
      sellerId: base.seller.id,
      gameServerId: base.gameServer.id,
      itemId: item.id,
      itemName: 'Pérola',
      itemPriceCents: 1800,
      itemImageKey: 'p',
      stockItemIds: [item.id],
      quantity: 2,
      totalCents: 3600,
      nick: 'Rafa_OB',
      termsVersion: 3,
      status: 'awaiting_payment',
      provider: null,
      providerPaymentId: null,
      qrCode: null,
    })
    const minutes = (order!.expiresAt.getTime() - before) / 60_000
    expect(minutes).toBeGreaterThan(14.9)
    expect(minutes).toBeLessThan(15.2)
    expect(order!.level20ConfirmedAt.getTime()).toBeGreaterThanOrEqual(before)
    expect(order!.termsAcceptedAt.getTime()).toBeGreaterThanOrEqual(before)
    expect(await stockOf(item.id)).toBe(1)
  })

  it('of a kit takes one unit of each piece per kit and keeps the list of pieces', async () => {
    const { kit, pieces } = await kitOf(2, 5, 9)
    expect(await createOrder(buyer, request(kit.slug, { quantity: 2 }))).toHaveProperty('number')
    const [order] = await allOrders()
    expect(order).toMatchObject({ itemId: kit.id, totalCents: 13998 })
    expect(order!.stockItemIds).toEqual(pieces.map((piece) => piece.id))
    expect(await Promise.all(pieces.map((piece) => stockOf(piece.id)))).toEqual([0, 3, 7])
  })

  it('keeps only the last nick of the buyer in that game server', async () => {
    const item = await createItem(base)
    await createOrder(buyer, request(item.slug, { nick: 'Primeiro' }))
    await longExpired(buyer)
    await createOrder(buyer, request(item.slug, { nick: 'Último' }))
    expect(await db.select().from(lastNicks)).toMatchObject([
      { userId: buyer.id, gameServerId: base.gameServer.id, nick: 'Último' },
    ])
  })
})

describe('refusals write nothing', () => {
  async function refused(slug: string, values: Partial<OrderRequest>, refusal: object) {
    const before = await db.select().from(items).orderBy(asc(items.id))
    expect(await createOrder(buyer, request(slug, values))).toEqual(refusal)
    expect(await allOrders()).toEqual([])
    expect(await db.$count(lastNicks)).toBe(0)
    expect(await db.select().from(items).orderBy(asc(items.id))).toEqual(before)
  }

  it('without a login, or as the seller', async () => {
    const item = await createItem(base)
    await expect(createOrder(null, request(item.slug))).rejects.toMatchObject({ status: 401 })
    await expect(
      createOrder({ ...buyer, role: 'seller' }, request(item.slug)),
    ).rejects.toMatchObject({ status: 403 })
    expect(await allOrders()).toEqual([])
  })

  it('below the minimum order of the settings, counting the quantity', async () => {
    const item = await createItem(base, { priceCents: 250, stock: 9 })
    await refused(item.slug, { quantity: 1 }, { refusal: 'belowMinimum' })
    await db.update(settings).set({ minOrderCents: 501 })
    await refused(item.slug, { quantity: 2 }, { refusal: 'belowMinimum' })
    await db.update(settings).set({ minOrderCents: 500 })
    expect(await createOrder(buyer, request(item.slug, { quantity: 2 }))).toHaveProperty('number')
  })

  it('sold out, more than there is, or a kit without pieces', async () => {
    await refused((await createItem(base, { stock: 0 })).slug, {}, { refusal: 'soldOut' })
    await refused(
      (await createItem(base, { stock: 2 })).slug,
      { quantity: 3 },
      { refusal: 'notEnough' },
    )
    await refused((await kitOf(5, 1, 5)).kit.slug, { quantity: 2 }, { refusal: 'notEnough' })
    await refused((await kitOf(5, 0, 5)).kit.slug, {}, { refusal: 'soldOut' })
    await refused((await createKit(base, [], {})).slug, {}, { refusal: 'soldOut' })
  })

  it('an unknown or inactive item, or one of another game server', async () => {
    const inactive = await createItem(base, { active: false })
    const elsewhere = await createItem(await createCatalogBase())
    for (const slug of ['nao-existe', inactive.slug, elsewhere.slug]) {
      await refused(slug, {}, { refusal: 'soldOut' })
    }
  })

  it('while the store has no terms, or with another version of them', async () => {
    const item = await createItem(base)
    await refused(item.slug, { termsVersion: 2 }, { refusal: 'termsChanged' })
    await db.update(settings).set({ termsVersion: null })
    await refused(item.slug, {}, { refusal: 'closed' })
    await db.delete(settings)
    await refused(item.slug, {}, { refusal: 'closed' })
  })

  it('a failure after the reservation leaves neither the order nor the reservation', async () => {
    // The table refuses a price of R$ 0, which the minimum normally stops before.
    await db.update(settings).set({ minOrderCents: 0 })
    const item = await createItem(base, { priceCents: 0, stock: 5 })
    await expect(createOrder(buyer, request(item.slug))).rejects.toThrow()
    expect(await stockOf(item.id)).toBe(5)
    expect(await allOrders()).toEqual([])
    expect(await db.$count(lastNicks)).toBe(0)
  })
})

describe('the same form sent twice', () => {
  it('is one order, even at the same time and for the last unit', async () => {
    const item = await createItem(base, { stock: 1 })
    const form = request(item.slug)
    const results = await race(
      'items',
      [item.id],
      [() => createOrder(buyer, form), () => createOrder(buyer, form)],
    )
    const [order, ...others] = await allOrders()
    expect(others).toEqual([])
    expect(results).toEqual([{ number: order!.number }, { number: order!.number }])
    expect(await createOrder(buyer, form)).toEqual({ number: order!.number })
    expect(await stockOf(item.id)).toBe(0)
  })

  it('changed, waits for the Pix of the first one, and then is another order', async () => {
    const item = await createItem(base, { stock: 5 })
    const form = request(item.slug)
    const first = await createOrder(buyer, form)
    expect(await createOrder(buyer, { ...form, quantity: 2 })).toEqual({
      refusal: 'tooManyUnpaid',
    })
    await longExpired(buyer)
    const second = await createOrder(buyer, { ...form, quantity: 2 })
    expect(second).toHaveProperty('number')
    expect(second).not.toEqual(first)
    expect(await stockOf(item.id)).toBe(2)
  })

  it('never shows the order of another buyer', async () => {
    const item = await createItem(base, { stock: 5 })
    const form = request(item.slug)
    const first = await createOrder(buyer, form)
    const second = await createOrder(await createBuyer('Ana'), form)
    expect(second).toHaveProperty('number')
    expect(second).not.toEqual(first)
  })
})

describe('races', () => {
  it('two buyers for the last unit: one buys, the other sees it sold out', async () => {
    const item = await createItem(base, { stock: 1 })
    const other = await createBuyer('Ana')
    const results = await race(
      'items',
      [item.id],
      [() => createOrder(buyer, request(item.slug)), () => createOrder(other, request(item.slug))],
    )
    expect(results.filter((result) => 'number' in result)).toHaveLength(1)
    expect(results).toContainEqual({ refusal: 'soldOut' })
    expect(await allOrders()).toHaveLength(1)
    expect(await stockOf(item.id)).toBe(0)
  })

  it('a kit and one of its pieces for the last unit: only one passes', async () => {
    const { kit, pieces } = await kitOf(1, 1, 1)
    const piece = pieces[1]!
    const other = await createBuyer('Ana')
    const results = await race(
      'items',
      [piece.id],
      [() => createOrder(buyer, request(kit.slug)), () => createOrder(other, request(piece.slug))],
    )
    expect(results.filter((result) => 'number' in result)).toHaveLength(1)
    expect(results).toContainEqual({ refusal: 'soldOut' })
    const left = await Promise.all(pieces.map(({ id }) => stockOf(id)))
    expect(left).toEqual('number' in results[0]! ? [0, 0, 0] : [1, 0, 1])
  })

  it('many buyers at once sell exactly the stock', async () => {
    const { kit, pieces } = await kitOf(7, 9, 20)
    const buyers = await Promise.all(Array.from({ length: 24 }, () => createBuyer()))
    const results = await Promise.all(
      buyers.map((person, index) =>
        createOrder(person, request(index % 2 ? kit.slug : pieces[index % 3]!.slug)),
      ),
    )
    const sold = await allOrders()
    expect(results.filter((result) => 'number' in result)).toHaveLength(sold.length)
    for (const [index, piece] of pieces.entries()) {
      const taken = sold.filter((order) => order.stockItemIds.includes(piece.id)).length
      expect(await stockOf(piece.id)).toBe([7, 9, 20][index]! - taken)
    }
  })
})

describe('unpaid orders of one account', () => {
  it('one at a time: a second order waits for the Pix of the first', async () => {
    const item = await createItem(base, { stock: 5 })
    expect(await createOrder(buyer, request(item.slug))).toHaveProperty('number')
    expect(await createOrder(buyer, request(item.slug))).toEqual({ refusal: 'tooManyUnpaid' })
    expect(await stockOf(item.id)).toBe(4)
  })

  it('are limited, also when the forms arrive together', async () => {
    const item = await createItem(base, { stock: 50 })
    const results = await Promise.all(
      Array.from({ length: MAX_UNPAID_ORDERS + 3 }, () => createOrder(buyer, request(item.slug))),
    )
    expect(results.filter((result) => 'number' in result)).toHaveLength(MAX_UNPAID_ORDERS)
    expect(results).toContainEqual({ refusal: 'tooManyUnpaid' })
    expect(await stockOf(item.id)).toBe(50 - MAX_UNPAID_ORDERS)

    const other = await createBuyer('Ana')
    expect(await createOrder(other, request(item.slug))).toHaveProperty('number')

    await db.update(orders).set({ status: 'expired' }).where(eq(orders.buyerId, buyer.id))
    expect(await createOrder(buyer, request(item.slug))).toHaveProperty('number')
  })

  it('leave out the ones past their time that the routine has not expired yet', async () => {
    const item = await createItem(base, { stock: 50 })
    for (let made = 0; made < MAX_UNPAID_ORDERS; made += 1) {
      expect(await createOrder(buyer, request(item.slug))).toHaveProperty('number')
    }
    expect(await createOrder(buyer, request(item.slug))).toEqual({ refusal: 'tooManyUnpaid' })

    // The Pix of one of them is over; the routine (every 60 s) has not seen it yet.
    const [first] = await allOrders()
    await db
      .update(orders)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(orders.id, first!.id))
    expect(await createOrder(buyer, request(item.slug))).toHaveProperty('number')
  })
})

describe('Pix left to expire', () => {
  const HOUR = 3_600_000

  /** An order of the buyer whose Pix ran out `hoursAgo` hours ago: expired, or not seen by the routine yet. */
  const ranOut = (
    item: Awaited<ReturnType<typeof createItem>>,
    hoursAgo: number,
    status: 'expired' | 'awaiting_payment' = 'expired',
  ) => insertOrder(buyer.id, item, { status, expiresAt: new Date(Date.now() - hoursAgo * HOUR) })

  it('two in 24 hours stop new orders until the older one is 24 hours old', async () => {
    const item = await createItem(base, { stock: 5 })
    await ranOut(item, 23)
    await ranOut(item, 1)
    const result = await createOrder(buyer, request(item.slug))
    expect(result).toMatchObject({ refusal: 'tooManyExpired' })
    // Free again in one hour, when the one of 23 hours ago turns 24.
    const until = (result as { until: Date }).until.getTime()
    expect(Math.abs(until - (Date.now() + HOUR))).toBeLessThan(60_000)
    expect(await stockOf(item.id)).toBe(5)
    expect(await createOrder(await createBuyer('Ana'), request(item.slug))).toHaveProperty('number')
  })

  it('count one past its time that the routine has not expired yet', async () => {
    const item = await createItem(base, { stock: 5 })
    await ranOut(item, 2)
    await ranOut(item, 0.1, 'awaiting_payment')
    expect(await createOrder(buyer, request(item.slug))).toMatchObject({
      refusal: 'tooManyExpired',
    })
  })

  it('one alone, or older than 24 hours, stops nothing', async () => {
    const item = await createItem(base, { stock: 5 })
    await ranOut(item, 30)
    await ranOut(item, 25)
    await ranOut(item, 3)
    expect(await createOrder(buyer, request(item.slug))).toHaveProperty('number')
  })
})
