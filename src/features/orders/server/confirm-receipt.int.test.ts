// Integration tests of "Confirmar que recebi" against the real Postgres: who may, and only once.
import { eq } from 'drizzle-orm'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { messages, orders, sellers } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { createCatalogBase, createItem, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { redirectOf } from '@/test/request'
import type { OrderStatus } from '../domain/order-status'
import { confirmReceipt } from './actions'

const { current, refreshed } = vi.hoisted(() => ({
  current: { user: null as User | null },
  refreshed: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ refresh: refreshed }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

let buyer: User

async function newOrder(status: OrderStatus) {
  await resetCatalog()
  const item = await createItem(await createCatalogBase())
  buyer = await createBuyer()
  current.user = buyer
  return createOrder(buyer.id, item, { status })
}
const statusOf = async (id: number) =>
  (await db.select().from(orders).where(eq(orders.id, id)))[0]!.status
const lines = async () => (await db.select().from(messages)).map((message) => message.text)

beforeEach(() => refreshed.mockClear())

it('the buyer delivers a shipped order and the page is drawn again', async () => {
  const order = await newOrder('shipped')
  await confirmReceipt(order.number)
  expect(await statusOf(order.id)).toBe('delivered')
  expect(refreshed).toHaveBeenCalledOnce()

  // The second click of an old page: nothing happens twice.
  await confirmReceipt(order.number)
  expect(await lines()).toEqual(['Entregue'])
})

it.each(['awaiting_payment', 'paid', 'cancelled'] as const)(
  'changes nothing in a %s order, and shows how it is',
  async (status) => {
    const order = await newOrder(status)
    await confirmReceipt(order.number)
    expect(await statusOf(order.id)).toBe(status)
    expect(await lines()).toEqual([])
    expect(refreshed).toHaveBeenCalledOnce()
  },
)

it('the seller and another buyer get the 404 page', async () => {
  const order = await newOrder('shipped')
  const seller: User = { ...(await createBuyer('Lumi')), role: 'seller' }
  await db.update(sellers).set({ userId: seller.id })
  for (const user of [seller, await createBuyer('Ana')]) {
    current.user = user
    await expect(confirmReceipt(order.number)).rejects.toMatchObject({
      digest: expect.stringContaining('404') as string,
    })
  }
  expect(await statusOf(order.id)).toBe('shipped')
})

it('the owner may, as support', async () => {
  const order = await newOrder('shipped')
  current.user = { ...(await createBuyer('Bel')), role: 'owner' }
  await confirmReceipt(order.number)
  expect(await statusOf(order.id)).toBe('delivered')
})

it('without a login, goes to the login and back to the order', async () => {
  const order = await newOrder('shipped')
  current.user = null
  const path = await redirectOf(confirmReceipt(order.number))
  expect(path).toBe(`/entrar?${new URLSearchParams({ voltar: `/pedido/${order.number}` })}`)
  expect(await statusOf(order.id)).toBe('shipped')
})

it('refuses what is not a number of an order', async () => {
  const order = await newOrder('shipped')
  for (const number of [`${order.number}`, -1, 1.5, null, { gt: 0 }]) {
    await expect(confirmReceipt(number as number)).rejects.toThrow()
  }
  expect(await statusOf(order.id)).toBe('shipped')
})
