// Integration tests of the automatic delivery ("entrega automática") against the real
// Postgres: 3 days after the shipping, once, and never before.
import { asc, eq } from 'drizzle-orm'
import { beforeEach, expect, it } from 'vitest'
import { db } from '@/db/client'
import { messages, orders, settings } from '@/db/schema'
import { demoSettings } from '@/features/demo/domain/demo-data'
import { createCatalogBase, createItem, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { race } from '@/test/race'
import { deliverShippedOrders } from './deliver'
import { transitionOrder } from './transition'

const DAY = 24 * 60 * 60_000
let buyerId: string
let item: Awaited<ReturnType<typeof createItem>>

beforeEach(async () => {
  await resetCatalog()
  await db.delete(settings)
  await db.insert(settings).values(demoSettings)
  item = await createItem(await createCatalogBase())
  buyerId = (await createBuyer()).id
})

/** An order shipped this long ago. */
function shipped(msAgo: number) {
  const shippedAt = new Date(Date.now() - msAgo)
  return createOrder(buyerId, item, {
    status: 'shipped',
    paidAt: new Date(shippedAt.getTime() - 60_000),
    shippedAt,
  })
}

const read = async (id: number) => (await db.select().from(orders).where(eq(orders.id, id)))[0]!
const lines = async (orderId: number) =>
  (
    await db
      .select({ author: messages.author, text: messages.text })
      .from(messages)
      .where(eq(messages.orderId, orderId))
      .orderBy(asc(messages.id))
  ).map((row) => `${row.author}: ${row.text}`)

const LINE = 'system: Entregue automaticamente, 3 dias depois do envio'

it('delivers an order shipped 3 days ago, once, with its line in the chat', async () => {
  const order = await shipped(3 * DAY + 1000)
  const start = Date.now()
  expect(await deliverShippedOrders()).toBe(1)
  const delivered = await read(order.id)
  expect(delivered.status).toBe('delivered')
  expect(delivered.deliveredAt!.getTime()).toBeGreaterThanOrEqual(start)

  expect(await deliverShippedOrders()).toBe(0)
  expect(await read(order.id)).toEqual(delivered)
  expect(await lines(order.id)).toEqual([LINE])
})

it('does not touch an order shipped 2 days ago, nor one in another state', async () => {
  const recent = await shipped(2 * DAY)
  const almost = await shipped(3 * DAY - 60_000)
  const old = { paidAt: new Date(Date.now() - 9 * DAY) }
  const paid = await createOrder(buyerId, item, { status: 'paid', ...old })
  expect(await deliverShippedOrders()).toBe(0)
  for (const order of [recent, almost, paid]) {
    expect(await read(order.id)).toEqual(order)
    expect(await lines(order.id)).toEqual([])
  }
})

it('follows the days of the settings, and does nothing without them', async () => {
  const order = await shipped(2 * DAY)
  await db.delete(settings)
  expect(await deliverShippedOrders()).toBe(0)
  await db.insert(settings).values({ ...demoSettings, autoConfirmDays: 1 })
  expect(await deliverShippedOrders()).toBe(1)
  expect(await lines(order.id)).toEqual(['system: Entregue automaticamente, 1 dia depois do envio'])
})

it('two routines at the same time deliver once', async () => {
  const { id } = await shipped(4 * DAY)
  const done = await race('orders', [id], [deliverShippedOrders, deliverShippedOrders])
  expect(done.toSorted()).toEqual([0, 1])
  expect(await lines(id)).toEqual([LINE])
})

it('the buyer confirming at the same moment: one line, of whoever came first', async () => {
  const { id } = await shipped(4 * DAY)
  const [byBuyer, byRoutine] = await race<boolean | number>(
    'orders',
    [id],
    [() => transitionOrder(id, 'shipped', 'delivered'), deliverShippedOrders],
  )
  expect(byRoutine).toBe(byBuyer ? 0 : 1)
  expect(await lines(id)).toEqual([byBuyer ? 'system: Entregue' : LINE])
})
