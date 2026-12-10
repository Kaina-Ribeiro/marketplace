// Integration tests for the catalog reads: the kit's stock and separate price are computed from
// its pieces, and every lookup is scoped to one game server.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { items } from '@/db/schema'
import {
  createCatalogBase,
  createGameServer,
  createItem,
  createKit,
  resetCatalog,
  type CatalogBase,
} from '@/test/catalog'
import { findItemBySlug } from './queries'

let base: CatalogBase

beforeEach(async () => {
  await resetCatalog()
  base = await createCatalogBase()
})

/** The Kit Ronin of the prototype: three pieces at R$ 30,00, the kit at R$ 69,99. */
async function createRonin(stocks: [number, number, number]) {
  const outfit = await createItem(base, { slug: 'roupa', priceCents: 3000, stock: stocks[0] })
  const hat = await createItem(base, { slug: 'chapeu', priceCents: 2500, stock: stocks[1] })
  const weapon = await createItem(base, { slug: 'arma', priceCents: 3500, stock: stocks[2] })
  await createKit(
    base,
    [
      { id: outfit.id, role: 'outfit' },
      { id: hat.id, role: 'hat' },
      { id: weapon.id, role: 'weapon' },
    ],
    { slug: 'kit-ronin', priceCents: 6999 },
  )
  return { outfit, hat, weapon }
}

describe('findItemBySlug', () => {
  it('returns an item with its own stock and no separate price', async () => {
    await createItem(base, { slug: 'perola', stock: 7, priceCents: 1800 })
    const item = await findItemBySlug(base.gameServer.id, 'perola')
    expect(item).toMatchObject({
      kind: 'item',
      slug: 'perola',
      priceCents: 1800,
      availableStock: 7,
      separatePriceCents: null,
      pieces: [],
    })
  })

  it('gives a kit the lowest stock among its pieces', async () => {
    await createRonin([3, 1, 2])
    const kit = await findItemBySlug(base.gameServer.id, 'kit-ronin')
    expect(kit?.availableStock).toBe(1)
  })

  it('sells the kit out when one piece is at 0', async () => {
    await createRonin([3, 0, 2])
    const kit = await findItemBySlug(base.gameServer.id, 'kit-ronin')
    expect(kit?.availableStock).toBe(0)
  })

  it('lowers the kit stock when a piece is sold alone', async () => {
    const { outfit } = await createRonin([2, 2, 2])
    await db.update(items).set({ stock: 1 }).where(eq(items.id, outfit.id))
    const kit = await findItemBySlug(base.gameServer.id, 'kit-ronin')
    expect(kit?.availableStock).toBe(1)
  })

  it('counts inactive pieces (a piece may be hidden from the shop and still be in a kit)', async () => {
    const { hat } = await createRonin([2, 2, 2])
    await db.update(items).set({ active: false }).where(eq(items.id, hat.id))
    const kit = await findItemBySlug(base.gameServer.id, 'kit-ronin')
    expect(kit?.availableStock).toBe(2)
  })

  it('treats a kit without pieces as sold out', async () => {
    await createKit(base, [], { slug: 'kit-vazio' })
    const kit = await findItemBySlug(base.gameServer.id, 'kit-vazio')
    expect(kit).toMatchObject({ availableStock: 0, separatePriceCents: 0, pieces: [] })
  })

  it('gives a kit the sum of its piece prices as separatePriceCents', async () => {
    await createRonin([1, 1, 1])
    const kit = await findItemBySlug(base.gameServer.id, 'kit-ronin')
    expect(kit).toMatchObject({ kind: 'kit', priceCents: 6999, separatePriceCents: 9000 })
  })

  it('lists the kit pieces in their order, with role, price and stock', async () => {
    await createRonin([3, 1, 2])
    const kit = await findItemBySlug(base.gameServer.id, 'kit-ronin')
    expect(
      kit?.pieces.map((piece) => [piece.slug, piece.role, piece.priceCents, piece.stock]),
    ).toEqual([
      ['roupa', 'outfit', 3000, 3],
      ['chapeu', 'hat', 2500, 1],
      ['arma', 'weapon', 3500, 2],
    ])
  })

  it('finds a slug only in the game server it was asked for', async () => {
    const other = { ...base, gameServer: await createGameServer() }
    await createItem(base, { slug: 'pet', stock: 1 })
    await createItem(other, { slug: 'pet', stock: 9 })

    expect((await findItemBySlug(base.gameServer.id, 'pet'))?.availableStock).toBe(1)
    expect((await findItemBySlug(other.gameServer.id, 'pet'))?.availableStock).toBe(9)
    expect(await findItemBySlug(base.gameServer.id, 'nao-existe')).toBeNull()
  })
})
