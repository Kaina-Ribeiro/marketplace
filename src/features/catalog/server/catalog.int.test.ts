// Integration tests for the catalog list (`/itens`), on the real Postgres with the demo data:
// the category, quality and search filters together, the three orders, and what must stay out
// (other game servers, inactive and sold-out items).
import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { categories, gameServers } from '@/db/schema'
import { demoGameServer } from '@/features/demo/domain/demo-data'
import { seedDemo } from '@/features/demo/server/seed'
import { createGameServer, createItem, createSeller, resetCatalog } from '@/test/catalog'
import { ensureTestBucket } from '@/test/storage'
import { EMPTY_FILTERS, type CatalogFilters } from '../domain/filters'
import { getCatalog } from './catalog'

let gameServerId: number

beforeAll(async () => {
  await ensureTestBucket()
  await resetCatalog()
  await seedDemo()
  const [gameServer] = await db
    .select()
    .from(gameServers)
    .where(eq(gameServers.slug, demoGameServer.slug))
  gameServerId = gameServer!.id

  const [perolas] = await db.select().from(categories).where(eq(categories.slug, 'perolas'))
  const seller = await createSeller('Outra')
  const other = { gameServer: await createGameServer('outro'), seller, category: perolas! }
  const here = { gameServer: gameServer!, seller, category: perolas! }
  const pearl = { quality: 'epic', name: 'Pérola intrusa' } as const
  await createItem(other, { ...pearl, slug: 'perola-de-outro-servidor' })
  await createItem(here, { ...pearl, slug: 'perola-inativa', active: false })
  await createItem(here, { ...pearl, slug: 'perola-esgotada', stock: 0 })
}, 60_000)

const list = (filters: Partial<CatalogFilters>) =>
  getCatalog(gameServerId, { ...EMPTY_FILTERS, ...filters })
const slugs = async (filters: Partial<CatalogFilters>) =>
  (await list(filters)).map((card) => card.slug)
const prices = async (filters: Partial<CatalogFilters>) =>
  (await list(filters)).map((card) => card.priceCents)

describe('getCatalog', () => {
  it('lists everything on sale, and only that', async () => {
    const all = await slugs({})
    expect(all).toHaveLength(24)
    expect(all).toContain('kit-ronin-feminino-completo')
    expect(all.filter((slug) => slug.startsWith('perola-'))).toHaveLength(3)
    expect(all).not.toContain('roupa-ronin-feminino')
  })

  it('opens with the ranking, then the rest as they were added', async () => {
    const all = await slugs({})
    expect(all.slice(0, 3)).toEqual([
      'cristais-pacote-com-1000',
      'perola-de-forca-nivel-4',
      'pet-golem-pequeno-3-estrelas',
    ])
    expect(all[7]).toBe('kit-ronin-feminino-completo')
    expect(all[8]).toBe('dama-do-orvalho-feminino')
  })

  it('combines category, quality and search', async () => {
    expect(await slugs({ category: 'perolas' })).toHaveLength(3)
    expect(await slugs({ category: 'perolas', quality: 'epic' })).toEqual([
      'perola-de-furia-nivel-3',
    ])
    expect(await slugs({ category: 'perolas', quality: 'excellent', search: 'furia' })).toEqual([
      'perola-de-furia-nivel-2',
    ])
    expect(await slugs({ category: 'cristais', quality: 'epic' })).toEqual([])
  })

  it('searches name and category, in any order, without accents or capitals', async () => {
    expect(await slugs({ search: 'PEROLA' })).toHaveLength(3)
    expect(await slugs({ search: 'Pets' })).toHaveLength(2)
    expect(await slugs({ search: 'ronin kit' })).toEqual(['kit-ronin-feminino-completo'])
    expect(await slugs({ search: 'máscara' })).toEqual(['mascara-do-vento-masculino'])
    expect(await slugs({ search: 'mascara' })).toEqual(['mascara-do-vento-masculino'])
  })

  it('treats LIKE wildcards and quotes as plain text', async () => {
    expect(await slugs({ search: '%' })).toEqual([])
    expect(await slugs({ search: '_' })).toEqual([])
    expect(await slugs({ search: "'; drop table items; --" })).toEqual([])
  })

  it('sorts by price both ways, inside the filter', async () => {
    expect(await prices({ category: 'perolas', sort: 'price-asc' })).toEqual([900, 1200, 1800])
    expect(await prices({ category: 'perolas', sort: 'price-desc' })).toEqual([1800, 1200, 900])
    const all = await prices({ sort: 'price-asc' })
    expect(all).toEqual([...all].sort((a, b) => a - b))
  })
})
