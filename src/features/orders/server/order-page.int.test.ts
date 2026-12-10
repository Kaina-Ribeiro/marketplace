// Integration tests of what the order's page and "Minhas compras" read, and of who may read it.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { orders, sellers, settings } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import {
  createCatalogBase,
  createItem,
  createKit,
  resetCatalog,
  type CatalogBase,
} from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { orderStatuses } from '../domain/order-status'
import { sendMessage } from './messages'
import { getOrderPage, getPurchases } from './order-page'
import { transitionOrder } from './transition'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

let base: CatalogBase
let buyer: User
let seller: User

beforeEach(async () => {
  await resetCatalog()
  await db.delete(settings)
  await db.insert(settings).values(demoSettings)
  base = await createCatalogBase()
  buyer = await createBuyer('Rafa_OB')
  seller = { ...(await createBuyer('Lumi')), role: 'seller' }
  await db.update(sellers).set({ userId: seller.id })
})

describe('getOrderPage', () => {
  it('shows what was bought, the dates, the chat and the rules of the store', async () => {
    const item = await createItem(base, { priceCents: 1800, level: 4, quality: 'excellent' })
    const order = await createOrder(buyer.id, item, {
      status: 'paid',
      itemName: 'Como era',
      quantity: 2,
    })
    await transitionOrder(order.id, 'paid', 'shipped')
    await sendMessage(seller, order.number, {
      text: 'Confere aí?',
      requestKey: crypto.randomUUID(),
    })

    const page = await getOrderPage(buyer, order.number)
    expect(page).toEqual({
      number: order.number,
      status: 'shipped',
      viewer: 'buyer',
      viewerId: buyer.id,
      name: 'Como era',
      image: null,
      quality: 'excellent',
      level: 4,
      buyerName: 'Rafa_OB',
      sellerName: 'Lumi',
      quantity: 2,
      totalCents: 3600,
      nick: 'Rafa_OB',
      paidAt: '2026-12-01T12:00:00.000Z',
      shippedAt: expect.any(String),
      deliveredAt: null,
      messages: [
        expect.objectContaining({ author: 'system', text: 'Enviado no correio do jogo' }),
        expect.objectContaining({ author: 'seller', mine: false, text: 'Confere aí?' }),
      ],
      deliveryTimeText:
        'Entrega em até 30 minutos, das 9h às 23h. Fora desse horário, a partir das 9h.',
      chatHours: { opensAtHour: 9, closesAtHour: 23, notice: 'Respondemos a partir das 9h' },
      now: expect.any(String),
    })
    expect(Math.abs(Date.now() - Date.parse(page.now))).toBeLessThan(10_000)
  })

  it("never carries the buyer's e-mail or anybody's id to the seller", async () => {
    const order = await createOrder(buyer.id, await createItem(base), { status: 'paid' })
    await sendMessage(buyer, order.number, { text: 'Oi', requestKey: crypto.randomUUID() })
    const page = await getOrderPage(seller, order.number)
    expect(page.viewer).toBe('seller')
    expect(JSON.stringify(page)).not.toContain(buyer.email)
    expect(JSON.stringify(page)).not.toContain(buyer.id)
  })

  it('opens for the owner as the store', async () => {
    const order = await createOrder(buyer.id, await createItem(base), { status: 'paid' })
    const owner: User = { ...(await createBuyer('Bel')), role: 'owner' }
    expect((await getOrderPage(owner, order.number)).viewer).toBe('owner')
  })

  it('answers the same to another buyer and for an order that does not exist', async () => {
    const order = await createOrder(buyer.id, await createItem(base), { status: 'paid' })
    const other: User = await createBuyer('Ana')
    await expect(getOrderPage(other, order.number)).rejects.toMatchObject({ status: 403 })
    await expect(getOrderPage(buyer, order.number + 1)).rejects.toMatchObject({ status: 403 })
    await expect(getOrderPage(null, order.number)).rejects.toMatchObject({ status: 401 })
  })

  it('works before the store has settings', async () => {
    await db.delete(settings)
    const order = await createOrder(buyer.id, await createItem(base), { status: 'paid' })
    expect(await getOrderPage(buyer, order.number)).toMatchObject({
      deliveryTimeText: '',
      chatHours: null,
    })
  })
})

describe('getPurchases', () => {
  it('lists the own orders in every state, the newest first', async () => {
    const item = await createItem(base, { saleUnit: 'pacote com 1.000', quality: 'rare' })
    const other = await createBuyer('Ana')
    for (const status of orderStatuses) await createOrder(buyer.id, item, { status })
    await createOrder(other.id, item, { status: 'paid' })

    const { purchases, now } = await getPurchases(buyer)
    expect(purchases.map((purchase) => purchase.status)).toEqual(orderStatuses.toReversed())
    expect(Date.parse(now)).not.toBeNaN()
    expect(purchases.find((purchase) => purchase.status === 'paid')).toEqual({
      number: expect.any(Number),
      status: 'paid',
      name: item.name,
      image: null,
      quality: 'rare',
      kind: 'item',
      saleUnit: 'pacote com 1.000',
      quantity: 1,
      pieces: 1,
      totalCents: item.priceCents,
      date: '2026-12-01T12:00:00.000Z',
    })
  })

  it('dates an order without a payment by the day it was made', async () => {
    const order = await createOrder(buyer.id, await createItem(base))
    const { purchases } = await getPurchases(buyer)
    expect(purchases[0]!.date).toBe(order.createdAt.toISOString())
  })

  it('counts the pieces a kit had when it was bought', async () => {
    const piece = await createItem(base)
    const kit = await createKit(base, [{ id: piece.id, role: 'hat' }])
    await createOrder(buyer.id, kit, { status: 'paid', stockItemIds: [piece.id, piece.id + 1] })
    expect((await getPurchases(buyer)).purchases[0]).toMatchObject({ kind: 'kit', pieces: 2 })
  })

  it('is empty for who bought nothing, the seller included, and asks a visitor to log in', async () => {
    await createOrder(buyer.id, await createItem(base), { status: 'paid' })
    expect((await getPurchases(seller)).purchases).toEqual([])
    await expect(getPurchases(null)).rejects.toMatchObject({ status: 401 })
    expect(await db.$count(orders)).toBe(1)
  })
})
