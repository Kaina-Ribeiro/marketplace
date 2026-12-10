// Integration tests of what the checkout and the Pix page read, and of who may read it.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { lastNicks, orders, sellers, settings } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import {
  createCatalogBase,
  createGameServer,
  createItem,
  createKit,
  resetCatalog,
  type CatalogBase,
} from '@/test/catalog'
import { createBuyer, createOrder } from '@/test/orders'
import { getCheckout, getPixPage } from './queries'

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

describe('getCheckout', () => {
  it('reads the item or the kit, the minimum, the terms and the last nick in this game server', async () => {
    const item = await createItem(base, { priceCents: 1800, stock: 3 })
    expect(await getCheckout(buyer, item.slug)).toMatchObject({
      item: { slug: item.slug, kind: 'item', priceCents: 1800, availableStock: 3 },
      minOrderCents: 500,
      termsVersion: 3,
      lastNick: '',
    })
    const elsewhere = await createGameServer()
    await db.insert(lastNicks).values([
      { userId: buyer.id, gameServerId: base.gameServer.id, nick: 'Rafa_OB' },
      { userId: buyer.id, gameServerId: elsewhere.id, nick: 'Outro' },
    ])
    const kit = await createKit(base, [{ id: item.id, role: 'hat' }])
    expect(await getCheckout(buyer, kit.slug)).toMatchObject({
      item: { kind: 'kit', availableStock: 3 },
      lastNick: 'Rafa_OB',
    })
  })

  it('is null for an item that is not there, and refuses who may not buy', async () => {
    const inactive = await createItem(base, { active: false })
    expect(await getCheckout(buyer, inactive.slug)).toBeNull()
    expect(await getCheckout(buyer, 'nao-existe')).toBeNull()
    await expect(getCheckout(null, inactive.slug)).rejects.toMatchObject({ status: 401 })
    await expect(getCheckout({ ...buyer, role: 'seller' }, 'x')).rejects.toMatchObject({
      status: 403,
    })
  })

  it('has no terms while the settings have none', async () => {
    const item = await createItem(base)
    await db.update(settings).set({ termsVersion: null })
    expect(await getCheckout(buyer, item.slug)).toMatchObject({ termsVersion: null })
    await db.delete(settings)
    expect(await getCheckout(buyer, item.slug)).toMatchObject({ termsVersion: null })
  })
})

describe('getPixPage', () => {
  it('shows the buyer what was bought, as it was', async () => {
    const item = await createItem(base, { priceCents: 1800, level: 4, quality: 'excellent' })
    const order = await createOrder(buyer.id, item, { itemName: 'Como era', quantity: 2 })
    const page = await getPixPage(buyer, order.number)
    expect(page).toMatchObject({
      number: order.number,
      status: 'awaiting_payment',
      name: 'Como era',
      quality: 'excellent',
      level: 4,
      sellerName: 'Lumi',
      quantity: 2,
      totalCents: 3600,
      nick: 'Rafa_OB',
      itemPath: `/item/${item.slug}`,
    })
    expect(page.secondsLeft).toBeGreaterThan(14 * 60)
    expect(page.secondsLeft).toBeLessThanOrEqual(15 * 60)
  })

  it('has no time left once the term ended or the order expired', async () => {
    const item = await createItem(base)
    const late = await createOrder(buyer.id, item, { expiresAt: new Date(Date.now() - 1000) })
    expect((await getPixPage(buyer, late.number)).secondsLeft).toBe(0)
    const expired = await createOrder(buyer.id, item, { status: 'expired' })
    expect((await getPixPage(buyer, expired.number)).secondsLeft).toBe(0)
  })

  it('answers the same to another buyer and for an order that does not exist', async () => {
    const order = await createOrder(buyer.id, await createItem(base))
    const other: User = await createBuyer('Ana')
    await expect(getPixPage(other, order.number)).rejects.toMatchObject({ status: 403 })
    await expect(getPixPage(buyer, order.number + 1)).rejects.toMatchObject({ status: 403 })
    await expect(getPixPage(null, order.number)).rejects.toMatchObject({ status: 401 })
    await expect(getPixPage(null, order.number + 1)).rejects.toMatchObject({ status: 401 })
  })

  it('opens for the owner and for the seller of the order', async () => {
    const order = await createOrder(buyer.id, await createItem(base))
    const person: User = await createBuyer('Lumi')
    const seller: User = { ...person, role: 'seller' }
    await expect(getPixPage(seller, order.number)).rejects.toMatchObject({ status: 403 })
    await db.update(sellers).set({ userId: seller.id })
    expect((await getPixPage(seller, order.number)).number).toBe(order.number)
    expect((await getPixPage({ ...person, role: 'owner' }, order.number)).number).toBe(order.number)
    expect(await db.$count(orders)).toBe(1)
  })
})
