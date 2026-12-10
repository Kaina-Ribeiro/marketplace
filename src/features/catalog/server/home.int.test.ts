// Integration tests for the home page reads, on the real Postgres with the demo data of the
// prototype (`pnpm seed`): the showcase, the category row, the ranking and the kit, each scoped
// to one game server. Ratings, weekly sales and the up/down marker have no source yet: they are the
// prototype's numbers in demo mode, and null outside it.
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { categories, gameServers, items } from '@/db/schema'
import { seedDemo } from '@/features/demo/server/seed'
import { demoGameServer, demoShowcaseItems } from '@/features/demo/domain/demo-data'
import { env } from '@/lib/env'
import { createGameServer, createItem, createSeller, resetCatalog } from '@/test/catalog'
import { ensureTestBucket } from '@/test/storage'
import { getHomeCategories, getHomeKit, getHomeRanking, getHomeShowcase } from './home'

let gameServerId: number

beforeEach(() => {
  env.demoMode = false
})

beforeAll(async () => {
  await ensureTestBucket()
  await resetCatalog()
  await seedDemo()
  const [row] = await db
    .select({ id: gameServers.id })
    .from(gameServers)
    .where(eq(gameServers.slug, demoGameServer.slug))
  gameServerId = row!.id

  // An item of another game server, in a shown category: it must never reach this home.
  const other = await createGameServer('outro')
  const [perolas] = await db.select().from(categories).where(eq(categories.slug, 'perolas'))
  await createItem(
    { gameServer: other, seller: await createSeller('Outra'), category: perolas! },
    { slug: 'perola-do-outro-servidor', rankingPosition: 1 },
  )
}, 60_000)

describe('getHomeShowcase', () => {
  it('lists the 23 active items and the kit of the game server, in showcase order', async () => {
    const showcase = await getHomeShowcase(gameServerId)
    expect(showcase).toHaveLength(24)
    expect(showcase.slice(0, 23).map((entry) => entry.slug)).toEqual(
      demoShowcaseItems.map((item) => item.slug),
    )
    expect(showcase.map((entry) => entry.slug)).not.toContain('roupa-ronin-feminino')
    expect(showcase.map((entry) => entry.slug)).not.toContain('perola-do-outro-servidor')
  })

  it('carries what a card shows', async () => {
    const showcase = await getHomeShowcase(gameServerId)
    const pearl = showcase.find((entry) => entry.slug === 'perola-de-furia-nivel-3')!
    expect(pearl).toMatchObject({
      kind: 'item',
      name: 'Pérola de Fúria nível 3',
      quality: 'epic',
      level: 3,
      priceCents: 1200,
      availableStock: 1,
      separatePriceCents: null,
      category: { slug: 'perolas', name: 'Pérolas' },
      sellerName: 'Lumi',
      pieceRoles: [],
      rating: null,
    })
    expect(pearl.image?.thumb).toMatch(/^\/imagens\/[0-9a-f-]{36}\/thumb\.webp$/)
    expect(pearl.image?.full).toMatch(/^\/imagens\/[0-9a-f-]{36}\/full\.webp$/)

    const kit = showcase.find((entry) => entry.kind === 'kit')!
    expect(kit).toMatchObject({
      priceCents: 6999,
      availableStock: 1,
      separatePriceCents: 9000,
      pieceRoles: ['outfit', 'hat', 'weapon'],
    })
  })

  it('carries the rating of every card in demo mode, and none outside it', async () => {
    const off = await getHomeShowcase(gameServerId)
    expect(off.every((entry) => entry.rating === null)).toBe(true)
    env.demoMode = true
    const on = await getHomeShowcase(gameServerId)
    expect(on.every((entry) => entry.rating !== null)).toBe(true)
    expect(on.find((entry) => entry.slug === 'super-estilingue-de-frutas')!.rating).toEqual({
      average: 4.8,
      count: 5,
    })
  })

  it('shows a changed price on the next read (no cache across requests)', async () => {
    await db.update(items).set({ priceCents: 1234 }).where(eq(items.slug, 'bencao-celeste'))
    const showcase = await getHomeShowcase(gameServerId)
    expect(showcase.find((entry) => entry.slug === 'bencao-celeste')!.priceCents).toBe(1234)
    await db.update(items).set({ priceCents: 990 }).where(eq(items.slug, 'bencao-celeste'))
  })

  it('leaves out what cannot be bought now (no stock left)', async () => {
    await db.update(items).set({ stock: 0 }).where(eq(items.slug, 'golem-mistico'))
    const showcase = await getHomeShowcase(gameServerId)
    expect(showcase.map((entry) => entry.slug)).not.toContain('golem-mistico')
    await db.update(items).set({ stock: 2 }).where(eq(items.slug, 'golem-mistico'))
  })
})

describe('getHomeCategories', () => {
  it('lists the 9 categories with an active item, in their order, with their icon', async () => {
    const rows = await getHomeCategories(gameServerId)
    expect(rows.map((row) => row.name)).toEqual([
      'Cristais',
      'Pérolas',
      'Pets',
      'Figuras',
      'Armas',
      'Pedras',
      'Evolução',
      'Cartas',
      'Kits',
    ])
    expect(rows[0]!.icon).toMatch(/^\/imagens\/[0-9a-f-]{36}\/thumb\.webp$/)
  })
})

describe('getHomeRanking', () => {
  it("is the owner's 8 picks in their order while there are no sales", async () => {
    const ranking = await getHomeRanking(gameServerId)
    expect(ranking.mode).toBe('picks')
    expect(ranking.entries.map((entry) => [entry.position, entry.slug])).toEqual([
      [1, 'cristais-pacote-com-1000'],
      [2, 'perola-de-forca-nivel-4'],
      [3, 'pet-golem-pequeno-3-estrelas'],
      [4, 'coroa-de-estrelas-feminino'],
      [5, 'super-faca-do-ronin'],
      [6, 'pedra-de-fortalecimento-nivel-5'],
      [7, 'bencao-celeste'],
      [8, 'kit-ronin-feminino-completo'],
    ])
    for (const entry of ranking.entries) {
      expect(entry.weeklySales).toBeNull()
      expect(entry.movement).toBeNull()
      expect(entry.rating).toBeNull()
    }
  })

  it("shows the prototype's numbers in demo mode, in the same order", async () => {
    env.demoMode = true
    const { mode, entries } = await getHomeRanking(gameServerId)
    expect(mode).toBe('sales')
    expect(
      entries.map(({ position, weeklySales, movement, rating }) => [
        position,
        weeklySales,
        movement,
        rating && { average: Number(rating.average.toFixed(1)), count: rating.count },
      ]),
    ).toEqual([
      [1, 41, null, { average: 4.9, count: 37 }],
      [2, 23, { kind: 'up', places: 1 }, { average: 5, count: 21 }],
      [3, 19, { kind: 'up', places: 3 }, { average: 4.8, count: 14 }],
      [4, 15, { kind: 'down', places: 1 }, { average: 4.9, count: 9 }],
      [5, 12, { kind: 'new' }, { average: 4.9, count: 11 }],
      [6, 11, { kind: 'down', places: 2 }, { average: 4.9, count: 52 }],
      [7, 9, { kind: 'same' }, { average: 5, count: 8 }],
      [8, 6, { kind: 'up', places: 2 }, { average: 5, count: 6 }],
    ])
  })

  it("stays the owner's picks in demo mode when no picked item has a number", async () => {
    env.demoMode = true
    const [other] = await db.select().from(gameServers).where(eq(gameServers.slug, 'outro'))
    const ranking = await getHomeRanking(other!.id)
    expect(ranking.mode).toBe('picks')
    expect(ranking.entries).toMatchObject([
      { slug: 'perola-do-outro-servidor', weeklySales: null, movement: null, rating: null },
    ])
  })
})

describe('getHomeKit', () => {
  it('is the Kit Ronin with its three pieces in order', async () => {
    const kit = await getHomeKit(gameServerId)
    expect(kit).toMatchObject({
      slug: 'kit-ronin-feminino-completo',
      name: 'Kit Ronin Feminino Completo',
      priceCents: 6999,
      separatePriceCents: 9000,
      availableStock: 1,
    })
    expect(kit!.pieces.map((piece) => [piece.role, piece.image === null])).toEqual([
      ['outfit', true],
      ['hat', true],
      ['weapon', false],
    ])
  })

  it('is null in a game server without a kit', async () => {
    const [other] = await db.select().from(gameServers).where(eq(gameServers.slug, 'outro'))
    expect(await getHomeKit(other!.id)).toBeNull()
  })
})
