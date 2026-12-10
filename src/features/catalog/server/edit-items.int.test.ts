// Integration tests of the panel's writes on items and kits, against the real Postgres: who may, what is
// stored, and that a sale at the same time never loses its units.
import { asc, eq } from 'drizzle-orm'
import sharp from 'sharp'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { categories, gameServers, items, kitPieces, orders, sellers, settings } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import { saveImage } from '@/features/media/server/images'
import { createOrder } from '@/features/orders/server/create-order'
import { createGameServer, createItem, createKit } from '@/test/catalog'
import { createPerson, createShop, statusOf, type Shop } from '@/test/panel'
import { renewsKeptPages } from '@/test/kept-pages'
import { race } from '@/test/race'
import { ensureTestBucket } from '@/test/storage'
import type { ItemForm, KitForm } from '../domain/item-form'
import { getCatalog } from './catalog'
import { EMPTY_FILTERS } from '../domain/filters'
import { changePrice, changeStock, saveItem, saveKit, showInStore } from './edit-items'
import { getPanelItem } from './panel-items'

let shop: Shop
/** The key of a photo that is in the storage. */
let photo: string

beforeAll(async () => {
  await ensureTestBucket()
  const picture = sharp({ create: { width: 8, height: 8, channels: 3, background: '#274' } })
  photo = (await saveImage(await picture.png().toBuffer())).key
})

beforeEach(async () => {
  shop = await createShop()
})

const row = async (id: number) => (await db.select().from(items).where(eq(items.id, id)))[0]!

const form = (values: Partial<ItemForm> = {}): ItemForm => ({
  name: 'Pérola de Força nível 4',
  category: 'perolas',
  quality: 'excellent',
  level: '4',
  price: '18,00',
  stock: '3',
  saleUnit: 'unidade',
  attributes: [{ label: 'Tipo', value: 'Pérola' }],
  ...values,
})
const visible = { photo: null, active: true }
const add = (user: User | null, values: Partial<ItemForm> = {}, sellerId?: number) =>
  saveItem(user, { id: null, sellerId }, form(values), visible)

async function added(...args: Parameters<typeof add>) {
  const saved = await add(...args)
  if ('errors' in saved) throw new Error(JSON.stringify(saved.errors))
  return row(saved.id)
}

describe('a new item', () => {
  it('belongs to the seller who adds it, in the current game server', async () => {
    const saved = await saveItem(shop.lumi, { id: null }, form(), { photo, active: false })
    expect(saved).toEqual({ id: expect.any(Number), slug: 'perola-de-forca-nivel-4' })
    expect(await row((saved as { id: number }).id)).toMatchObject({
      kind: 'item',
      gameServerId: shop.base.gameServer.id,
      sellerId: shop.base.seller.id,
      categoryId: shop.base.category.id,
      name: 'Pérola de Força nível 4',
      slug: 'perola-de-forca-nivel-4',
      quality: 'excellent',
      level: 4,
      priceCents: 1800,
      stock: 3,
      saleUnit: 'unidade',
      attributes: [{ label: 'Tipo', value: 'Pérola' }],
      imageKey: photo,
      active: false,
      rankingPosition: null,
    })
  })

  it('a seller cannot add one for someone else', async () => {
    const item = await added(shop.lumi, {}, shop.ofLia.seller.id)
    expect(item.sellerId).toBe(shop.base.seller.id)
  })

  it('the owner says who sells it; with one seller in the shop, it is that one', async () => {
    expect((await added(shop.bel, {}, shop.ofLia.seller.id)).sellerId).toBe(shop.ofLia.seller.id)
    const missing = { errors: { seller: 'Escolha quem vende este item.' } }
    expect(await add(shop.bel)).toEqual(missing)
    expect(await add(shop.bel, {}, 999)).toEqual(missing)
    await db.update(sellers).set({ active: false }).where(eq(sellers.id, shop.ofLia.seller.id))
    expect(await add(shop.bel, {}, shop.ofLia.seller.id)).toEqual(missing)
    expect((await added(shop.bel)).sellerId).toBe(shop.base.seller.id)
  })

  it('refuses a visitor, a buyer and a seller without an active profile', async () => {
    expect(await statusOf(add(null))).toBe(401)
    expect(await statusOf(add(shop.rafa))).toBe(403)
    expect(await statusOf(add(await createPerson('Nova', 'seller')))).toBe(403)
    await db.update(sellers).set({ active: false })
    expect(await statusOf(add(shop.lumi))).toBe(403)
    expect(await db.$count(items)).toBe(0)
  })

  it('gets an address of its own when the name repeats, also at the same time', async () => {
    const saved = await Promise.all([add(shop.lumi), add(shop.lia), add(shop.lumi)])
    expect(saved.map((item) => ('slug' in item ? item.slug : null)).toSorted()).toEqual([
      'perola-de-forca-nivel-4',
      'perola-de-forca-nivel-4-2',
      'perola-de-forca-nivel-4-3',
    ])
  })

  it('may repeat the address of another game server', async () => {
    const gameServer = await createGameServer('dd-novo')
    await db.update(gameServers).set({ sortOrder: 9 }).where(eq(gameServers.id, gameServer.id))
    await createItem({ ...shop.base, gameServer }, { slug: 'perola-de-forca-nivel-4' })
    expect((await added(shop.lumi)).slug).toBe('perola-de-forca-nivel-4')
  })

  it('writes nothing when the form has something wrong', async () => {
    expect(await add(shop.lumi, { name: '', price: '0' })).toEqual({
      errors: { name: 'Escreva o nome do item.', price: 'Escreva um preço, como 6,00.' },
    })
    const category = { errors: { category: 'Escolha a categoria.' } }
    expect(await add(shop.lumi, { category: 'nada' })).toEqual(category)
    expect(await add(shop.lumi, { category: 'kits' })).toEqual(category)
    expect(await db.$count(items)).toBe(0)
  })

  it.each([
    'images/123e4567-e89b-42d3-a456-426614174000',
    'chat/123e4567-e89b-42d3-a456-426614174000',
    '../x',
  ])('refuses %s, a photo the shop did not store', async (key) => {
    expect(await saveItem(shop.lumi, { id: null }, form(), { photo: key, active: true })).toEqual({
      errors: { photo: 'Essa foto não está mais guardada. Escolha de novo.' },
    })
  })
})

describe("the store's kept pages (src/lib/store-cache.ts)", () => {
  it('are renewed by a new item and by a change of its price, its stock or its showing', async () => {
    expect(await renewsKeptPages(() => add(shop.lumi))).toBe(true)
    const { id } = await added(shop.lumi, { name: 'Pérola de Força nível 5' })
    expect(await renewsKeptPages(() => changePrice(shop.lumi, id, 990))).toBe(true)
    expect(await renewsKeptPages(() => changeStock(shop.lumi, id, { seen: 3, wanted: 10 }))).toBe(
      true,
    )
    expect(await renewsKeptPages(() => showInStore(shop.lumi, id, false))).toBe(true)
  })
})

describe('editing an item', () => {
  const edit = (user: User | null, id: number, values: Partial<ItemForm> = {}, stockSeen = 3) =>
    saveItem(user, { id, stockSeen }, form(values), visible)

  it('changes every field and keeps the address, the seller and the ranking', async () => {
    const before = await added(shop.lumi)
    await db.update(items).set({ rankingPosition: 2 })
    const [gems] = await db
      .insert(categories)
      .values({ name: 'Pedras', slug: 'pedras' })
      .returning()
    const saved = await saveItem(
      shop.lumi,
      { id: before.id, stockSeen: 3 },
      {
        name: 'Pedra nível 5',
        category: 'pedras',
        quality: 'rare',
        level: '',
        price: '2,50',
        stock: '100',
        saleUnit: '',
        attributes: [],
      },
      { photo, active: false },
    )
    expect(saved).toEqual({ id: before.id, slug: before.slug })
    expect(await row(before.id)).toMatchObject({
      name: 'Pedra nível 5',
      slug: 'perola-de-forca-nivel-4',
      sellerId: shop.base.seller.id,
      rankingPosition: 2,
      categoryId: gems!.id,
      quality: 'rare',
      level: null,
      priceCents: 250,
      stock: 100,
      saleUnit: null,
      attributes: [],
      imageKey: photo,
      active: false,
    })
  })

  it('keeps the photo when the form brings none', async () => {
    const item = await createItem(shop.base, { imageKey: photo })
    await edit(shop.lumi, item.id)
    expect((await row(item.id)).imageKey).toBe(photo)
  })

  it('the seller of the item and the owner may; nobody else, and not a kit', async () => {
    const item = await createItem(shop.base, { name: 'Antes', stock: 3 })
    const kit = await createKit(shop.base, [{ id: item.id, role: 'hat' }], { name: 'Kit' })
    expect(await statusOf(edit(null, item.id))).toBe(401)
    expect(await statusOf(edit(shop.rafa, item.id))).toBe(403)
    expect(await statusOf(edit(shop.lia, item.id))).toBe(403)
    expect(await statusOf(edit({ ...shop.lumi, role: 'buyer' }, item.id))).toBe(403)
    expect(await statusOf(edit(shop.lumi, 999))).toBe(403)
    expect(await statusOf(edit(shop.lumi, kit.id))).toBe(403)
    expect((await row(item.id)).name).toBe('Antes')
    expect(await edit(shop.bel, item.id, { name: 'Da dona' })).toMatchObject({ id: item.id })
    expect((await row(item.id)).name).toBe('Da dona')
  })

  it('does not reach an item of another game server', async () => {
    const gameServer = await createGameServer('dd-novo')
    await db.update(gameServers).set({ sortOrder: 9 }).where(eq(gameServers.id, gameServer.id))
    const item = await createItem({ ...shop.base, gameServer })
    expect(await statusOf(edit(shop.bel, item.id))).toBe(403)
  })

  it('leaves the stock of now when only the rest was edited', async () => {
    const item = await createItem(shop.base, { stock: 1 })
    await edit(shop.lumi, item.id, { stock: '3' }, 3)
    expect((await row(item.id)).stock).toBe(1)
  })
})

describe('one field at a time, from the list', () => {
  it('the price, with what it was, to put it back', async () => {
    const { id } = await createItem(shop.base, { priceCents: 600 })
    expect(await changePrice(shop.lumi, id, 990)).toEqual({ before: 600, after: 990 })
    expect(await changePrice(shop.lumi, id, 600)).toEqual({ before: 990, after: 600 })
    expect((await row(id)).priceCents).toBe(600)
  })

  it('in the shop or hidden: the shop shows it at once', async () => {
    const { id } = await createItem(shop.base, { name: 'Cristais', stock: 2 })
    const onShow = async () =>
      (await getCatalog(shop.base.gameServer.id, EMPTY_FILTERS)).map((card) => card.name)
    expect(await onShow()).toEqual(['Cristais'])
    expect(await showInStore(shop.lumi, id, false)).toEqual({ before: true, after: false })
    expect(await onShow()).toEqual([])
    expect(await showInStore(shop.lumi, id, true)).toEqual({ before: false, after: true })
    expect(await onShow()).toEqual(['Cristais'])
  })

  it('the stock, and back', async () => {
    const { id } = await createItem(shop.base, { stock: 3 })
    const changed = await changeStock(shop.lumi, id, { seen: 3, wanted: 10 })
    expect(changed).toEqual({ before: 3, after: 10 })
    const undo = { seen: changed.after, wanted: changed.before }
    expect(await changeStock(shop.lumi, id, undo)).toEqual({ before: 10, after: 3 })
  })

  it('two edits at the same time are both there', async () => {
    const { id } = await createItem(shop.base, { stock: 3 })
    const more = () => changeStock(shop.lumi, id, { seen: 3, wanted: 4 })
    await race('items', [id], [more, more])
    expect((await row(id)).stock).toBe(5)
  })

  it.each([
    ['the price', (user: User | null, id: number) => changePrice(user, id, 1)],
    ['the stock', (user: User | null, id: number) => changeStock(user, id, { seen: 5, wanted: 9 })],
    ['the shop', (user: User | null, id: number) => showInStore(user, id, false)],
  ])('%s: only the seller of the item and the owner', async (_name, change) => {
    const item = await createItem(shop.base)
    expect(await statusOf(change(null, item.id))).toBe(401)
    expect(await statusOf(change(shop.rafa, item.id))).toBe(403)
    expect(await statusOf(change(shop.lia, item.id))).toBe(403)
    expect(await statusOf(change(shop.lumi, 999))).toBe(403)
    expect(await row(item.id)).toMatchObject({ priceCents: 1000, stock: 5, active: true })
    expect(await statusOf(change(shop.lumi, item.id))).toBe('allowed')
    expect(await statusOf(change(shop.bel, item.id))).toBe('allowed')
  })

  it('a kit has a price and may be hidden, but has no stock to change', async () => {
    const piece = await createItem(shop.base)
    const kit = await createKit(shop.base, [{ id: piece.id, role: 'hat' }])
    await changePrice(shop.lumi, kit.id, 500)
    await showInStore(shop.lumi, kit.id, false)
    expect(await row(kit.id)).toMatchObject({ priceCents: 500, active: false, stock: 0 })
    expect(await statusOf(changeStock(shop.lumi, kit.id, { seen: 5, wanted: 9 }))).toBe(403)
  })
})

describe('a sale at the same time', () => {
  const buy = (slug: string, quantity = 1) =>
    createOrder(shop.rafa, {
      slug,
      quantity,
      nick: 'Rafa_OB',
      termsVersion: 1,
      checkoutKey: crypto.randomUUID(),
    })

  beforeEach(async () => {
    await db.delete(settings)
    await db.insert(settings).values({ ...demoSettings, termsVersion: 1, minOrderCents: 0 })
  })

  it('never loses its units to a stock edit, whichever comes first', async () => {
    for (let round = 0; round < 5; round += 1) {
      const item = await createItem(shop.base, { stock: 3 })
      const [, sold] = await race<unknown>(
        'items',
        [item.id],
        [() => changeStock(shop.lumi, item.id, { seen: 3, wanted: 10 }), () => buy(item.slug)],
      )
      expect(sold).toHaveProperty('number')
      expect((await row(item.id)).stock).toBe(9)
      await db.delete(orders)
    }
  })

  it('never loses its units to the item form, also when the form did not touch the stock', async () => {
    for (let round = 0; round < 5; round += 1) {
      const item = await createItem(shop.base, { stock: 3 })
      const target = { id: item.id, stockSeen: 3 }
      const [sold] = await race<unknown>(
        'items',
        [item.id],
        [() => buy(item.slug, 2), () => saveItem(shop.lumi, target, form({ stock: '3' }), visible)],
      )
      expect(sold).toHaveProperty('number')
      expect((await row(item.id)).stock).toBe(1)
      await db.delete(orders)
    }
  })

  it('of a kit being edited is of the kit before or after, never the price of one and the pieces of the other', async () => {
    const [a, b, c] = [
      await createItem(shop.base),
      await createItem(shop.base),
      await createItem(shop.base),
    ]
    for (let round = 0; round < 5; round += 1) {
      const pieces = [
        { id: a.id, role: 'outfit' as const },
        { id: b.id, role: 'hat' as const },
      ]
      const kit = await createKit(shop.base, pieces, { priceCents: 1000 })
      const edited = { outfit: String(a.id), hat: String(c.id), weapon: '' }
      const kitForm = { name: 'Kit', quality: 'epic', price: '20,00', pieces: edited }
      const calls = [() => saveKit(shop.lumi, kit.id, kitForm, visible), () => buy(kit.slug)]
      await race<unknown>('items', [kit.id], round % 2 ? calls : calls.toReversed())
      const [order] = await db.select().from(orders)
      expect([
        { itemPriceCents: 1000, stockItemIds: [a.id, b.id] },
        { itemPriceCents: 2000, stockItemIds: [a.id, c.id] },
      ]).toContainEqual({
        itemPriceCents: order!.itemPriceCents,
        stockItemIds: order!.stockItemIds,
      })
      await db.delete(orders)
    }
  })

  it('takes the last unit that is being taken off: either sold or refused, never below 0', async () => {
    const item = await createItem(shop.base, { stock: 1 })
    const [changed, sold] = await race<unknown>(
      'items',
      [item.id],
      [() => changeStock(shop.lumi, item.id, { seen: 1, wanted: 0 }), () => buy(item.slug)],
    )
    expect((await row(item.id)).stock).toBe(0)
    expect(changed).toMatchObject({ after: 0 })
    expect(['number' in (sold as object), 'refusal' in (sold as object)]).toContain(true)
  })

  it('an order keeps the name, price and photo of the day it was made', async () => {
    const item = await createItem(shop.base, { name: 'Antes', priceCents: 600, imageKey: photo })
    await buy(item.slug)
    const changed = form({ name: 'Depois', price: '9,90', stock: '4' })
    await saveItem(shop.lumi, { id: item.id, stockSeen: 4 }, changed, {
      photo: null,
      active: false,
    })
    expect(await db.select().from(orders)).toMatchObject([
      { itemName: 'Antes', itemPriceCents: 600, totalCents: 600, itemImageKey: photo },
    ])
  })
})

describe('kits', () => {
  type Pieces = Partial<Record<'outfit' | 'hat' | 'weapon', number>>
  const kitForm = (pieces: Pieces, values: Partial<KitForm> = {}): KitForm => ({
    name: 'Kit Ronin',
    quality: 'epic',
    price: '69,99',
    pieces: {
      outfit: String(pieces.outfit ?? ''),
      hat: String(pieces.hat ?? ''),
      weapon: String(pieces.weapon ?? ''),
    },
    ...values,
  })
  const addKit = (user: User | null, pieces: Pieces) =>
    saveKit(user, null, kitForm(pieces), visible)
  const piecesOf = (kitId: number) =>
    db
      .select({ id: kitPieces.pieceId, role: kitPieces.role, sortOrder: kitPieces.sortOrder })
      .from(kitPieces)
      .where(eq(kitPieces.kitId, kitId))
      .orderBy(asc(kitPieces.sortOrder))
  const refused = { errors: { pieces: 'Uma das peças não pode entrar neste kit. Escolha outra.' } }

  let outfit: typeof items.$inferSelect
  let hat: typeof items.$inferSelect
  beforeEach(async () => {
    outfit = await createItem(shop.base, { name: 'Roupa', priceCents: 3000, stock: 4 })
    hat = await createItem(shop.base, { name: 'Chapéu', priceCents: 2500, stock: 2 })
  })

  it('a new kit has its pieces, no stock of its own and the category of the kits', async () => {
    const saved = await addKit(shop.lumi, { outfit: outfit.id, hat: hat.id })
    expect(saved).toEqual({ id: expect.any(Number), slug: 'kit-ronin' })
    const { id } = saved as { id: number }
    expect(await row(id)).toMatchObject({
      kind: 'kit',
      sellerId: shop.base.seller.id,
      categoryId: shop.kits.id,
      priceCents: 6999,
      stock: 0,
      attributes: [{ label: 'Tipo', value: 'Kit' }],
    })
    expect(await getPanelItem(shop.lumi, id)).toMatchObject({
      availableStock: 2,
      separatePriceCents: 5500,
      pieces: [{ role: 'outfit' }, { role: 'hat' }],
    })
  })

  it('is sold by who sells its pieces: the owner adds one too, a stranger does not', async () => {
    const own = { outfit: outfit.id, hat: hat.id }
    const saved = await addKit(shop.bel, own)
    expect((await row((saved as { id: number }).id)).sellerId).toBe(shop.base.seller.id)
    expect(await statusOf(addKit(null, own))).toBe(401)
    expect(await statusOf(addKit(shop.rafa, own))).toBe(403)
    expect(await addKit(shop.lia, own)).toEqual(refused)
  })

  it('refuses pieces of two sellers, of another game server, kits and ids that do not exist', async () => {
    const crown = await createItem(shop.ofLia)
    const gameServer = await createGameServer('dd-novo')
    await db.update(gameServers).set({ sortOrder: 9 }).where(eq(gameServers.id, gameServer.id))
    const foreign = await createItem({ ...shop.base, gameServer })
    const kit = await createKit(shop.base, [{ id: hat.id, role: 'hat' }])
    for (const wrong of [crown.id, foreign.id, kit.id, 999, 2 ** 31]) {
      expect(await addKit(shop.bel, { outfit: outfit.id, hat: wrong })).toEqual(refused)
    }
    expect(await db.$count(items, eq(items.kind, 'kit'))).toBe(1)
  })

  it('an edit changes the pieces all at once and keeps the address, the category and the rest', async () => {
    const knife = await createItem(shop.base, { name: 'Faca', stock: 9 })
    const kit = await createKit(
      shop.base,
      [
        { id: outfit.id, role: 'outfit' },
        { id: hat.id, role: 'hat' },
      ],
      { slug: 'kit-velho', attributes: [{ label: 'Tipo', value: 'Traje' }], imageKey: photo },
    )
    const changed = kitForm({ weapon: knife.id, outfit: outfit.id }, { price: '50' })
    expect(await saveKit(shop.lumi, kit.id, changed, visible)).toEqual({
      id: kit.id,
      slug: 'kit-velho',
    })
    expect(await piecesOf(kit.id)).toEqual([
      { id: outfit.id, role: 'outfit', sortOrder: 0 },
      { id: knife.id, role: 'weapon', sortOrder: 1 },
    ])
    expect(await row(kit.id)).toMatchObject({
      name: 'Kit Ronin',
      slug: 'kit-velho',
      priceCents: 5000,
      categoryId: shop.base.category.id,
      attributes: [{ label: 'Tipo', value: 'Traje' }],
      imageKey: photo,
    })
  })

  it('only the seller of the kit and the owner edit it, with pieces of that seller', async () => {
    const kit = await createKit(shop.base, [{ id: hat.id, role: 'hat' }])
    const crown = await createItem(shop.ofLia)
    const good = kitForm({ outfit: outfit.id, hat: hat.id })
    const bad = kitForm({ outfit: outfit.id, hat: crown.id })
    expect(await statusOf(saveKit(shop.lia, kit.id, good, visible))).toBe(403)
    expect(await statusOf(saveKit(shop.lumi, hat.id, good, visible))).toBe(403)
    expect(await saveKit(shop.bel, kit.id, bad, visible)).toEqual(refused)
    expect(await piecesOf(kit.id)).toHaveLength(1)
    expect(await saveKit(shop.bel, kit.id, good, visible)).toMatchObject({ id: kit.id })
  })

  it('two edits at the same time leave the pieces of one of them', async () => {
    const knife = await createItem(shop.base, { name: 'Faca' })
    const kit = await createKit(shop.base, [{ id: hat.id, role: 'hat' }])
    const save = (pieces: Pieces) => () => saveKit(shop.lumi, kit.id, kitForm(pieces), visible)
    await race(
      'items',
      [kit.id],
      [save({ outfit: outfit.id, hat: hat.id }), save({ outfit: outfit.id, weapon: knife.id })],
    )
    const pieces = (await piecesOf(kit.id)).map((piece) => piece.role)
    expect([
      ['outfit', 'hat'],
      ['outfit', 'weapon'],
    ]).toContainEqual(pieces)
  })

  it('hiding a piece keeps the kit on sale; selling it out sells the kit out', async () => {
    const saved = await addKit(shop.lumi, { outfit: outfit.id, hat: hat.id })
    const { id } = saved as { id: number }
    const onShow = async () =>
      (await getCatalog(shop.base.gameServer.id, EMPTY_FILTERS)).map((card) => card.name)
    await showInStore(shop.lumi, hat.id, false)
    expect(await onShow()).toEqual(['Roupa', 'Kit Ronin'])
    await changeStock(shop.lumi, hat.id, { seen: 2, wanted: 0 })
    expect(await onShow()).toEqual(['Roupa'])
    expect((await getPanelItem(shop.lumi, id)).availableStock).toBe(0)
  })
})
