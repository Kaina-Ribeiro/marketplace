// Integration tests of what the panel reads about the orders, against the real Postgres: each seller only
// her own, the e-mail and the refunds only for the owner, and "Mensagem nova" per person.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { sellers, settings, users, type items } from '@/db/schema'
import type { Role, User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import {
  createCatalogBase,
  createItem,
  createKit,
  createSeller,
  resetCatalog,
} from '@/test/catalog'
import { createBuyer, createOrder, type NewOrder } from '@/test/orders'
import { panelViews } from '../domain/panel'
import { orderStatuses, type OrderStatus } from '../domain/order-status'
import { getMessages, sendMessage } from './messages'
import { getOrderPage } from './order-page'
import { getPanelCounts, getPanelOrder, getPanelOrders, PANEL_PAGE_SIZE } from './panel'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

let base: Awaited<ReturnType<typeof createCatalogBase>>
let item: typeof items.$inferSelect
let buyer: User
let seller: User
let otherSeller: User
let owner: User

const person = async (name: string, role: Role): Promise<User> => ({
  ...(await createBuyer(name)),
  role,
})

beforeEach(async () => {
  await resetCatalog()
  await db.delete(settings)
  await db.insert(settings).values(demoSettings)
  base = await createCatalogBase()
  item = await createItem(base, { name: 'Cristais', quality: 'rare', saleUnit: 'pacote com 1.000' })
  buyer = await createBuyer('Yuri')
  seller = await person('Lumi', 'seller')
  otherSeller = await person('Lia', 'seller')
  owner = await person('Bel', 'owner')
  await db.update(sellers).set({ userId: seller.id }).where(eq(sellers.id, base.seller.id))
  const lia = await createSeller('Lia')
  await db.update(sellers).set({ userId: otherSeller.id }).where(eq(sellers.id, lia.id))
})

const newOrder = (status: OrderStatus, values: Partial<NewOrder> = {}) =>
  createOrder(buyer.id, item, { status, ...values })
/** An order waiting to be sent, paid this many minutes ago. */
const paidAgo = (minutes: number) =>
  newOrder('paid', { paidAt: new Date(Date.now() - minutes * 60_000) })
const numbers = async (...args: Parameters<typeof getPanelOrders>) =>
  (await getPanelOrders(...args)).orders.map((order) => order.number)
const write = (user: User, number: number, text: string) =>
  sendMessage(user, number, { text, requestKey: crypto.randomUUID() })

describe('who sees what', () => {
  it('is only for the panel: 401 without a login, 403 for a buyer, also of the own order', async () => {
    const order = await newOrder('paid')
    for (const [user, status] of [
      [null, 401],
      [buyer, 403],
    ] as const) {
      await expect(getPanelCounts(user)).rejects.toMatchObject({ status })
      await expect(getPanelOrder(user, order.number)).rejects.toMatchObject({ status })
      for (const view of panelViews) {
        await expect(getPanelOrders(user, { view })).rejects.toMatchObject({ status })
      }
    }
  })

  it('a seller never sees an order of another seller', async () => {
    const order = await newOrder('paid')
    await newOrder('shipped')
    for (const view of ['to_send', 'sent', 'all'] as const) {
      expect(await numbers(otherSeller, { view })).toEqual([])
    }
    expect(await numbers(otherSeller, { view: 'all', search: String(order.number) })).toEqual([])
    expect(await getPanelCounts(otherSeller)).toEqual({ toSend: 0, sent: 0, refundDue: 0 })
    await expect(getPanelOrder(otherSeller, order.number)).rejects.toMatchObject({ status: 403 })
    await expect(getPanelOrder(seller, order.number + 99)).rejects.toMatchObject({ status: 403 })
  })

  it('the owner sees the orders of every seller', async () => {
    const order = await newOrder('paid')
    expect(await numbers(owner, { view: 'to_send' })).toEqual([order.number])
    expect((await getPanelOrder(owner, order.number)).number).toBe(order.number)
  })

  it("the buyer's e-mail goes to the owner only, and only a real one", async () => {
    const order = await newOrder('paid')
    const sellers = [
      await getPanelOrder(seller, order.number),
      await getPanelOrders(seller, { view: 'all' }),
    ]
    expect(JSON.stringify(sellers)).not.toContain('@')
    expect((await getPanelOrder(seller, order.number)).support).toBeNull()

    const email = async () => (await getPanelOrder(owner, order.number)).support!.buyerEmail
    expect(await email()).toBeNull()
    await db.update(users).set({ emailVerified: true }).where(eq(users.id, buyer.id))
    expect(await email()).toBe(buyer.email)
  })

  it('a payment without stock, and what there is to refund, are for the owner only', async () => {
    const order = await newOrder('paid_out_of_stock')
    expect(await numbers(seller, { view: 'all' })).toEqual([])
    await expect(getPanelOrder(seller, order.number)).rejects.toMatchObject({ status: 403 })
    await expect(getPanelOrders(seller, { view: 'refund_due' })).rejects.toMatchObject({
      status: 403,
    })
    expect(await getPanelCounts(seller)).toMatchObject({ refundDue: 0 })
    expect(await numbers(owner, { view: 'all' })).toEqual([order.number])
  })
})

describe('the lists', () => {
  it('to send: only the paid ones, the one to send first on top', async () => {
    const late = await paidAgo(10)
    const first = await paidAgo(20)
    for (const status of orderStatuses) if (status !== 'paid') await newOrder(status)
    expect(await numbers(seller, { view: 'to_send' })).toEqual([first.number, late.number])
  })

  it('sent: the last one sent on top', async () => {
    const at = (hour: number) => ({ shippedAt: new Date(Date.UTC(2026, 11, 1, hour)) })
    const second = await newOrder('shipped', at(15))
    const first = await newOrder('shipped', at(14))
    const third = await newOrder('shipped', at(16))
    expect(await numbers(seller, { view: 'sent' })).toEqual(
      [third, second, first].map((order) => order.number),
    )
  })

  it('to refund: paid without stock, or cancelled, until it is given back', async () => {
    const at = (hour: number) => ({ paidAt: new Date(Date.UTC(2026, 11, 1, hour)) })
    const cancelled = await newOrder('cancelled', at(12))
    const outOfStock = await newOrder('paid_out_of_stock', at(11))
    const refundedAt = new Date()
    await newOrder('cancelled', { refundedAt, refundedBy: owner.id })
    for (const status of ['paid', 'shipped', 'delivered', 'expired'] as const) {
      await newOrder(status)
    }
    expect(await numbers(owner, { view: 'refund_due' })).toEqual([
      outOfStock.number,
      cancelled.number,
    ])
  })

  it('all: every order that was paid, the newest on top', async () => {
    const made = []
    for (const status of orderStatuses) made.push(await newOrder(status))
    const paid = made.filter((order) => order.paidAt).reverse()
    expect(await numbers(owner, { view: 'all' })).toEqual(paid.map((order) => order.number))
  })

  it('all: in pages', async () => {
    const made = []
    for (let i = 0; i < PANEL_PAGE_SIZE + 1; i += 1) made.push((await newOrder('delivered')).number)
    const first = await getPanelOrders(seller, { view: 'all' })
    expect(first.orders).toHaveLength(PANEL_PAGE_SIZE)
    expect(first.more).toBe(true)
    expect(first.orders.at(-1)!.number).toBe(made[1])
    const rest = await getPanelOrders(seller, { view: 'all', pages: 2 })
    expect(rest.orders.map((order) => order.number)).toEqual(made.toReversed())
    expect(rest.more).toBe(false)
  })

  it('all: by a part of the nick or by the number', async () => {
    const yuri = await newOrder('paid', { nick: 'Mestre_Yuri' })
    const rafa = await newOrder('delivered', { nick: '100%Rafa' })
    const search = (text: string) => numbers(seller, { view: 'all', search: text })
    expect(await search(' yuri ')).toEqual([yuri.number])
    expect(await search(String(rafa.number))).toEqual([rafa.number])
    expect(await search('%')).toEqual([rafa.number])
    expect(await search('e_Y')).toEqual([yuri.number])
    expect(await search('\\')).toEqual([])
    expect(await search('99999999999999')).toEqual([])
    expect(await search('  ')).toEqual([rafa.number, yuri.number])
  })
})

it('counts what there is to do', async () => {
  for (const status of orderStatuses) await newOrder(status)
  await newOrder('paid')
  await newOrder('cancelled', { refundedAt: new Date(), refundedBy: owner.id })
  expect(await getPanelCounts(seller)).toEqual({ toSend: 2, sent: 1, refundDue: 0 })
  expect(await getPanelCounts(owner)).toEqual({ toSend: 2, sent: 1, refundDue: 2 })
})

describe('an order', () => {
  it('has what the screens draw', async () => {
    const order = await newOrder('paid', { quantity: 5, nick: 'MestreYuri' })
    expect(await getPanelOrder(seller, order.number)).toEqual({
      number: order.number,
      status: 'paid',
      nick: 'MestreYuri',
      buyerName: 'Yuri',
      name: 'Cristais',
      image: null,
      quality: 'rare',
      kind: 'item',
      saleUnit: 'pacote com 1.000',
      quantity: 5,
      pieces: 1,
      kitPieces: [],
      totalCents: order.totalCents,
      paidAt: order.paidAt!.toISOString(),
      shippedAt: null,
      deliveredAt: null,
      // Paid at 9:00 in São Paulo, when the store opens.
      sendBy: '2026-12-01T12:30:00.000Z',
      late: true,
      lastMessage: null,
      hasNewMessage: false,
      support: null,
    })
  })

  it('is late only after its time, and has none once it is sent', async () => {
    // Two open days: it cannot be over yet, whatever the hour of the test.
    await db.update(settings).set({ deliveryMinutes: 1440 })
    const order = await paidAgo(1)
    expect(await getPanelOrder(seller, order.number)).toMatchObject({ late: false })
    const sent = await newOrder('shipped')
    expect(await getPanelOrder(seller, sent.number)).toMatchObject({ sendBy: null, late: false })
  })

  it('has no time while the store has no settings', async () => {
    await db.delete(settings)
    const order = await newOrder('paid')
    expect(await getPanelOrder(seller, order.number)).toMatchObject({ sendBy: null, late: false })
  })

  it("shows the pieces of the kit that was bought, from the order's own list", async () => {
    const hat = await createItem(base, { name: 'Chapéu' })
    const outfit = await createItem(base, { name: 'Roupa' })
    const gone = await createItem(base, { name: 'Saiu do kit' })
    const kit = await createKit(base, [
      { id: outfit.id, role: 'outfit' },
      { id: hat.id, role: 'hat' },
    ])
    const stockItemIds = [hat.id, outfit.id, gone.id]
    const order = await createOrder(buyer.id, kit, { status: 'paid', stockItemIds })
    await newOrder('paid')
    const page = await getPanelOrder(seller, order.number)
    expect(page).toMatchObject({ kind: 'kit', pieces: 3 })
    expect(page.kitPieces).toEqual([
      { role: 'outfit', name: 'Roupa', image: null },
      { role: 'hat', name: 'Chapéu', image: null },
      { role: null, name: 'Saiu do kit', image: null },
    ])
  })

  it('tells the owner about the refund: due, or who gave it back and when', async () => {
    const support = async (number: number) => (await getPanelOrder(owner, number)).support
    const refundedAt = new Date()
    const given = await newOrder('cancelled', { refundedAt, refundedBy: owner.id })
    expect(await support((await newOrder('cancelled')).number)).toMatchObject({ refundDue: true })
    expect(await support((await newOrder('paid')).number)).toMatchObject({ refundDue: false })
    expect(await support(given.number)).toMatchObject({
      refundDue: false,
      refundedAt: refundedAt.toISOString(),
      refundedBy: 'Bel',
    })
  })
})

describe('"Mensagem nova"', () => {
  const isNew = async (user: User, number: number) =>
    (await getPanelOrder(user, number)).hasNewMessage

  it('lasts until that person opens the chat, whoever else did', async () => {
    const order = await newOrder('paid')
    await write(buyer, order.number, 'Já posso abrir o correio?')
    expect(await isNew(seller, order.number)).toBe(true)
    // The list and the order in the panel are not the chat.
    await getPanelOrders(seller, { view: 'all' })
    expect(await isNew(seller, order.number)).toBe(true)

    await getOrderPage(owner, order.number)
    expect(await isNew(owner, order.number)).toBe(false)
    expect(await isNew(seller, order.number)).toBe(true)
    await getOrderPage(seller, order.number)
    expect(await isNew(seller, order.number)).toBe(false)
  })

  it('comes back with the next message, and goes when the open chat brings it', async () => {
    const order = await newOrder('paid')
    const first = await write(buyer, order.number, 'Oi')
    await getMessages(seller, order.number)
    await write(buyer, order.number, 'Chegou?')
    expect(await isNew(seller, order.number)).toBe(true)
    await getMessages(seller, order.number, first!.id)
    expect(await isNew(seller, order.number)).toBe(false)
    // A chat that was already open in another tab asks again from an older message.
    await getMessages(seller, order.number, first!.id)
    expect(await isNew(seller, order.number)).toBe(false)
  })

  it('is not about what the person wrote, nor about the steps of the order', async () => {
    const order = await newOrder('paid')
    await write(seller, order.number, 'Já vou mandar')
    expect(await isNew(seller, order.number)).toBe(false)
    expect(await isNew(owner, order.number)).toBe(true)
  })

  it('comes with the last message that a person wrote', async () => {
    const order = await newOrder('paid')
    await write(buyer, order.number, 'Oi')
    await write(seller, order.number, 'Já vou mandar')
    const { lastMessage } = await getPanelOrder(seller, order.number)
    expect(lastMessage).toEqual({
      author: 'seller',
      mine: true,
      text: 'Já vou mandar',
      hasPhoto: false,
      createdAt: expect.any(String) as string,
    })
  })
})
