// Integration tests of the expiry against the real Postgres: the stock comes back once, whatever
// runs at the same time.
import { asc, eq } from 'drizzle-orm'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { items, kitPieces, orders } from '@/db/schema'
import {
  createCatalogBase,
  createItem,
  createKit,
  resetCatalog,
  type CatalogBase,
} from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { renewsKeptPages } from '@/test/kept-pages'
import { race } from '@/test/race'
import { expireOrders } from './expire'
import { transitionOrder } from './transition'

let base: CatalogBase
let buyerId: string

beforeEach(async () => {
  await resetCatalog()
  base = await createCatalogBase()
  buyerId = (await createBuyer()).id
})

const past = () => new Date(Date.now() - 1000)
const statusOf = async (id: number) =>
  (await db.select({ status: orders.status }).from(orders).where(eq(orders.id, id)))[0]!.status
const stocks = async () =>
  (await db.select({ stock: items.stock }).from(items).orderBy(asc(items.id))).map(
    (row) => row.stock,
  )

it('expires only unpaid orders past their time and gives their stock back', async () => {
  const item = await createItem(base, { stock: 0 })
  const late = await createOrder(buyerId, item, { quantity: 2, expiresAt: past() })
  const waiting = await createOrder(buyerId, item)
  const paid = await createOrder(buyerId, item, { status: 'paid', expiresAt: past() })

  expect(await expireOrders()).toBe(1)
  expect(await stocks()).toEqual([2])
  expect(await statusOf(late.id)).toBe('expired')
  expect(await statusOf(waiting.id)).toBe('awaiting_payment')
  expect(await statusOf(paid.id)).toBe('paid')

  expect(await expireOrders()).toBe(0)
  expect(await stocks()).toEqual([2])
})

it('two routines at the same time give the stock back once', async () => {
  const item = await createItem(base, { stock: 0 })
  const order = await createOrder(buyerId, item, { expiresAt: past() })
  const expired = await race('orders', [order.id], [expireOrders, expireOrders])
  expect(expired.toSorted()).toEqual([0, 1])
  expect(await stocks()).toEqual([1])
})

it('a payment at the same moment: the stock stays with the order that was paid', async () => {
  const item = await createItem(base, { stock: 0 })
  const order = await createOrder(buyerId, item, { expiresAt: past() })
  const [paid, expired] = await race<boolean | number>(
    'orders',
    [order.id],
    [() => transitionOrder(order.id, 'awaiting_payment', 'paid'), expireOrders],
  )
  expect(expired).toBe(paid ? 0 : 1)
  expect(await stocks()).toEqual([paid ? 0 : 1])
})

it('gives back the pieces the order took, not the ones the kit has today', async () => {
  const [old, kept, added] = [
    await createItem(base, { stock: 0 }),
    await createItem(base, { stock: 0 }),
    await createItem(base, { stock: 0 }),
  ]
  const kit = await createKit(base, [
    { id: old.id, role: 'outfit' },
    { id: kept.id, role: 'hat' },
  ])
  await createOrder(buyerId, kit, { stockItemIds: [old.id, kept.id], expiresAt: past() })
  await db.update(kitPieces).set({ pieceId: added.id }).where(eq(kitPieces.pieceId, old.id))

  expect(await expireOrders()).toBe(1)
  expect(await stocks()).toEqual([1, 1, 0, 0])
})

it('an order that fails stays as it was and does not stop the others', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  const full = await createItem(base, { stock: 2_147_483_647 })
  const item = await createItem(base, { stock: 0 })
  const failing = await createOrder(buyerId, full, { expiresAt: new Date(0) })
  await createOrder(buyerId, item, { expiresAt: past() })

  expect(await expireOrders()).toBe(1)
  expect(await statusOf(failing.id)).toBe('awaiting_payment')
  expect(await stocks()).toEqual([2_147_483_647, 1])
  expect(errors).toHaveBeenCalledOnce()
  errors.mockRestore()
})

it("renews the store's kept pages when an order expired, and not when none did", async () => {
  const item = await createItem(base, { stock: 0 })
  expect(await renewsKeptPages(() => expireOrders())).toBe(false)
  await createOrder(buyerId, item, { expiresAt: past() })
  expect(await renewsKeptPages(() => expireOrders())).toBe(true)
})
