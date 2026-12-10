// Integration tests of what the panel reads of the items, against the real Postgres: whose items each
// person sees, and what the list and the edit page say of them.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, pool } from '@/db/client'
import { gameServers, items, users } from '@/db/schema'
import { createGameServer, createItem, createKit } from '@/test/catalog'
import { createShop, statusOf, type Shop } from '@/test/panel'
import {
  getItemFormOptions,
  getPanelItem,
  getPanelItems,
  getPieceOptions,
  getShelf,
} from './panel-items'

let shop: Shop
beforeEach(async () => {
  shop = await createShop()
})

const names = async (...args: Parameters<typeof getPanelItems>) =>
  (await getPanelItems(...args)).map((item) => item.name)

describe('the list', () => {
  it('has the own items for a seller and everything for the owner, hidden and sold out too', async () => {
    await createItem(shop.base, { name: 'Cristais' })
    await createItem(shop.base, { name: 'Faca', active: false })
    await createItem(shop.ofLia, { name: 'Coroa', stock: 0 })
    expect(await names(shop.lumi)).toEqual(['Cristais', 'Faca'])
    expect(await names(shop.lia)).toEqual(['Coroa'])
    expect(await names(shop.bel)).toEqual(['Cristais', 'Faca', 'Coroa'])
  })

  it('refuses who is not logged in and who buys, also one who sold before', async () => {
    await createItem(shop.base)
    expect(await statusOf(getPanelItems(null))).toBe(401)
    expect(await statusOf(getPanelItems(shop.rafa))).toBe(403)
    expect(await statusOf(getPanelItems({ ...shop.lumi, role: 'buyer' }))).toBe(403)
  })

  it('stays inside the current game server', async () => {
    const gameServer = await createGameServer('dd-novo')
    await db.update(gameServers).set({ sortOrder: 9 }).where(eq(gameServers.id, gameServer.id))
    await createItem({ ...shop.base, gameServer }, { name: 'Outro servidor' })
    await createItem(shop.base, { name: 'Cristais' })
    expect(await names(shop.bel)).toEqual(['Cristais'])
    await db.update(gameServers).set({ active: false })
    expect(await names(shop.bel)).toEqual([])
  })

  it('says what each line shows; a kit has what its pieces allow', async () => {
    const attributes = [
      { label: 'Tipo', value: 'Chapéu' },
      { label: 'Defesa', value: '+12' },
    ]
    const hat = await createItem(shop.base, {
      name: 'Chapéu',
      stock: 2,
      level: 4,
      saleUnit: 'par',
      attributes,
    })
    const outfit = await createItem(shop.base, { name: 'Roupa', stock: 7 })
    const pieces = [
      { id: outfit.id, role: 'outfit' as const },
      { id: hat.id, role: 'hat' as const },
    ]
    await createKit(shop.base, pieces, { name: 'Kit', priceCents: 1500 })
    const [first, , kit] = await getPanelItems(shop.lumi)
    expect(first).toEqual({
      id: hat.id,
      kind: 'item',
      name: 'Chapéu',
      slug: hat.slug,
      category: 'Pérolas',
      quality: 'common',
      level: 4,
      saleUnit: 'par',
      sellerName: 'Lumi',
      priceCents: 1000,
      availableStock: 2,
      active: true,
      rankingPosition: null,
      image: null,
      attributes,
      pieces: [],
    })
    expect(kit).toMatchObject({ kind: 'kit', name: 'Kit', priceCents: 1500, availableStock: 2 })
  })

  /** A kit of three pieces with these stocks. */
  async function createFullKit(name: string, ...stocks: [number, number, number]) {
    const roles = ['outfit', 'hat', 'weapon'] as const
    const pieces = []
    for (const [index, stock] of stocks.entries()) {
      const { id } = await createItem(shop.base, { name: `${name}, ${roles[index]}`, stock })
      pieces.push({ id, role: roles[index]! })
    }
    const { id } = await createKit(shop.base, pieces, { name })
    return { id, pieces }
  }

  it('has the pieces of each kit in their order, with the stock of each one', async () => {
    const ronin = await createFullKit('Ronin', 3, 0, 1)
    const anjo = await createFullKit('Anjo', 5, 6, 7)
    const [outfit, hat, weapon] = ronin.pieces
    await db.update(items).set({ active: false }).where(eq(items.id, hat!.id))
    for (const person of [shop.lumi, shop.bel]) {
      const list = await getPanelItems(person)
      const piecesOf = (id: number) => list.find((item) => item.id === id)!.pieces
      const common = { quality: 'common', priceCents: 1000, image: null }
      expect(piecesOf(ronin.id)).toEqual([
        { ...common, ...outfit, name: 'Ronin, outfit', stock: 3, active: true },
        { ...common, ...hat, name: 'Ronin, hat', stock: 0, active: false },
        { ...common, ...weapon, name: 'Ronin, weapon', stock: 1, active: true },
      ])
      expect(piecesOf(anjo.id).map((piece) => piece.stock)).toEqual([5, 6, 7])
      // The list and the edit page say the same.
      expect(piecesOf(ronin.id)).toEqual((await getPanelItem(person, ronin.id)).pieces)
    }
    expect(await getPanelItems(shop.lia)).toEqual([])
  })

  it('reads the pieces of all kits at once', async () => {
    const queriesOfList = async () => {
      const query = vi.spyOn(pool, 'query')
      try {
        await getPanelItems(shop.lumi)
        return query.mock.calls.length
      } finally {
        query.mockRestore()
      }
    }
    await createFullKit('Um', 1, 1, 1)
    const withOne = await queriesOfList()
    expect(withOne).toBeGreaterThan(0)
    await createFullKit('Dois', 1, 1, 1)
    await createFullKit('Três', 1, 1, 1)
    expect(await queriesOfList()).toBe(withOne)
  })
})

describe('one item, to edit', () => {
  it('opens for its seller and the owner; anyone else gets what a missing item gets', async () => {
    const { id } = await createItem(shop.base)
    expect(await getPanelItem(shop.lumi, id)).toMatchObject({ id })
    expect(await getPanelItem(shop.bel, id)).toMatchObject({ id })
    expect(await statusOf(getPanelItem(null, id))).toBe(401)
    expect(await statusOf(getPanelItem(shop.lia, id))).toBe(403)
    expect(await statusOf(getPanelItem(shop.rafa, id))).toBe(403)
    expect(await statusOf(getPanelItem(shop.bel, id + 1))).toBe(403)
  })

  it('does not open an item of another game server', async () => {
    const gameServer = await createGameServer('dd-novo')
    await db.update(gameServers).set({ sortOrder: 9 }).where(eq(gameServers.id, gameServer.id))
    const { id } = await createItem({ ...shop.base, gameServer })
    expect(await statusOf(getPanelItem(shop.bel, id))).toBe(403)
  })

  it('has the fields of the form, and the kits the item is a piece of', async () => {
    const image = 'images/123e4567-e89b-42d3-a456-426614174000'
    const hat = await createItem(shop.base, {
      name: 'Chapéu',
      stock: 2,
      priceCents: 2500,
      imageKey: image,
      active: false,
      attributes: [{ label: 'Tipo', value: 'Chapéu' }],
    })
    const outfit = await createItem(shop.base, { name: 'Roupa', priceCents: 3000 })
    const pieces = [
      { id: outfit.id, role: 'outfit' as const },
      { id: hat.id, role: 'hat' as const },
    ]
    const kit = await createKit(shop.base, pieces, { name: 'Kit Ronin', priceCents: 4000 })

    expect(await getPanelItem(shop.lumi, hat.id)).toMatchObject({
      categorySlug: 'perolas',
      imageKey: image,
      attributes: [{ label: 'Tipo', value: 'Chapéu' }],
      availableStock: 2,
      separatePriceCents: null,
      pieces: [],
      inKits: [{ id: kit.id, name: 'Kit Ronin' }],
    })
    const thumb = '/imagens/123e4567-e89b-42d3-a456-426614174000/thumb.webp'
    expect(await getPanelItem(shop.lumi, kit.id)).toMatchObject({
      kind: 'kit',
      availableStock: 2,
      separatePriceCents: 5500,
      inKits: [],
      pieces: [
        { role: 'outfit', id: outfit.id, name: 'Roupa', priceCents: 3000, stock: 5, active: true },
        { role: 'hat', id: hat.id, name: 'Chapéu', stock: 2, active: false, image: { thumb } },
      ],
    })
  })
})

describe('what the forms offer', () => {
  it('every category but Kits, and who may sell: everyone for the owner, only the person for a seller', async () => {
    const own = [{ slug: 'perolas', name: 'Pérolas' }]
    expect(await getItemFormOptions(shop.lumi)).toEqual({
      categories: own,
      sellers: [{ id: shop.base.seller.id, name: 'Lumi' }],
    })
    expect(await getItemFormOptions(shop.bel)).toEqual({
      categories: own,
      sellers: [
        { id: shop.ofLia.seller.id, name: 'Lia' },
        { id: shop.base.seller.id, name: 'Lumi' },
      ],
    })
    expect(await statusOf(getItemFormOptions(shop.rafa))).toBe(403)
  })

  it('two others that are on sale, for the shop window', async () => {
    const edited = await createItem(shop.base, { name: 'Pérola' })
    await createItem(shop.base, { name: 'Escondida', active: false })
    await createItem(shop.base, { name: 'Esgotada', stock: 0 })
    for (const name of ['Coroa', 'Faca', 'Pedra']) await createItem(shop.ofLia, { name })
    const around = async (id: number | null) =>
      (await getShelf(shop.lumi, id)).neighbours.map((card) => card.name)
    expect(await around(edited.id)).toEqual(['Coroa', 'Faca'])
    expect(await around(null)).toEqual(['Pérola', 'Coroa'])
    expect(await statusOf(getShelf(shop.rafa, null))).toBe(403)
  })

  it('as pieces, the items of that seller in the game server, hidden ones too, and no kit', async () => {
    const hat = await createItem(shop.base, { name: 'Chapéu', active: false })
    const outfit = await createItem(shop.base, { name: 'Roupa' })
    await createKit(shop.base, [{ id: hat.id, role: 'hat' }], { name: 'Kit' })
    const crown = await createItem(shop.ofLia, { name: 'Coroa' })
    const ids = async (...args: Parameters<typeof getPieceOptions>) =>
      (await getPieceOptions(...args)).map((piece) => piece.id)

    expect(await ids(shop.lumi)).toEqual([hat.id, outfit.id])
    expect(await ids(shop.lumi, shop.ofLia.seller.id)).toEqual([])
    expect(await ids(shop.bel)).toEqual([hat.id, crown.id, outfit.id])
    expect(await ids(shop.bel, shop.ofLia.seller.id)).toEqual([crown.id])
    expect(await statusOf(getPieceOptions(shop.rafa))).toBe(403)
    expect(await getPieceOptions(shop.bel, shop.ofLia.seller.id)).toEqual([
      {
        id: crown.id,
        sellerId: shop.ofLia.seller.id,
        name: 'Coroa',
        quality: 'common',
        category: 'Pérolas',
        priceCents: 1000,
        stock: 5,
        active: true,
        image: null,
      },
    ])
  })
})

it('a seller without a profile yet has an empty list', async () => {
  const [row] = await db
    .insert(users)
    .values({ name: 'Nova', email: 'nova@marketplace.test', role: 'seller' })
    .returning()
  await createItem(shop.base)
  expect(await db.$count(items)).toBe(1)
  expect(await getPanelItems(row!)).toEqual([])
})
