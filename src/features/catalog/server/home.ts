import 'server-only'

// The home page reads (task 1.5): the showcase, the category row, the "Mais vendidos" ranking and
// the kit block. Each takes the game server (from getCurrentGameServer()) and is memoized only
// inside one request: there is no cache across requests, so a changed price shows on the next
// visit (docs/ARCHITECTURE.md, "Rendering and cache"). Weekly sales and the up/down marker come from
// numbers.ts, ratings from the reviews; each is null when there is none to show.
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '@/db/client'
import { categories, items } from '@/db/schema'
import { imageUrl } from '@/features/media/server/images'
import type { PieceRole } from '../domain/card'
import type { Movement } from '../domain/numbers'
import { readCards, onSale, toImage, type CatalogCard, type CatalogImage } from './cards'
import { weekNumbers } from './numbers'
import { availableStockSql, kitPiecesOf, separatePriceCentsSql } from './queries'

/** A category of the home's row. */
export type HomeCategory = { slug: string; name: string; icon: string | null }

/** One row of the ranking. */
export type HomeRankingEntry = CatalogCard & {
  position: number
  /** Units sold in the last 7 days; null when there is none to show (numbers.ts). */
  weeklySales: number | null
  /** Where it went since last week; null for the first place and without weekly sales. */
  movement: Movement | null
}

/**
 * The ranking. `picks`: the owner's order (`items.rankingPosition`), shown while
 * there are no sales. `sales`: with the numbers of the week, in demo mode only until orders exist
 * (phase 3); the order is still the owner's.
 */
export type HomeRanking = { mode: 'picks' | 'sales'; entries: HomeRankingEntry[] }

/** The kit block: the kit, its price against the pieces bought apart, and its pieces. */
export type HomeKit = {
  slug: string
  name: string
  priceCents: number
  separatePriceCents: number
  availableStock: number
  image: CatalogImage | null
  pieces: { role: PieceRole; name: string; image: CatalogImage | null }[]
}

/** Everything on sale in the game server, items and kits, in the order they were added. */
export const getHomeShowcase = cache(async (gameServerId: number): Promise<CatalogCard[]> => {
  return (await readCards(onSale(gameServerId), [asc(items.id)])).map((entry) => entry.card)
})

/** The categories that have an active item in the game server, in their order. */
export const getHomeCategories = cache(async (gameServerId: number): Promise<HomeCategory[]> => {
  const rows = await db
    .select({ slug: categories.slug, name: categories.name, icon: categories.icon })
    .from(categories)
    .where(
      sql`exists (select 1 from ${items} where ${items.categoryId} = ${categories.id}
        and ${items.gameServerId} = ${gameServerId} and ${items.active} = true)`,
    )
    .orderBy(asc(categories.sortOrder), asc(categories.id))
  return rows.map((row) => ({ ...row, icon: row.icon ? imageUrl(row.icon, 'thumb') : null }))
})

/** The ranking: the owner's picks, on sale, in her order. */
export const getHomeRanking = cache(async (gameServerId: number): Promise<HomeRanking> => {
  const rows = await readCards(and(onSale(gameServerId), isNotNull(items.rankingPosition)), [
    asc(items.rankingPosition),
    asc(items.id),
  ])
  const entries = rows.map((row, index) => {
    const week = weekNumbers(row.card.slug)
    return {
      ...row.card,
      // A pick that is not on sale now leaves no empty place.
      position: index + 1,
      weeklySales: week?.sales ?? null,
      movement: week?.movement ?? null,
    }
  })
  const hasSales = entries.some((entry) => entry.weeklySales !== null)
  return { mode: hasSales ? 'sales' : 'picks', entries }
})

/** The kit block: the first kit on sale in the game server, or null when there is none. */
export const getHomeKit = cache(async (gameServerId: number): Promise<HomeKit | null> => {
  const [kit] = await db
    .select({
      id: items.id,
      slug: items.slug,
      name: items.name,
      priceCents: items.priceCents,
      imageKey: items.imageKey,
      availableStock: availableStockSql,
      separatePriceCents: separatePriceCentsSql,
    })
    .from(items)
    .where(and(onSale(gameServerId), eq(items.kind, 'kit')))
    .orderBy(asc(items.id))
    .limit(1)
  if (!kit) return null
  const pieces = await kitPiecesOf(kit.id)
  return {
    slug: kit.slug,
    name: kit.name,
    priceCents: kit.priceCents,
    separatePriceCents: kit.separatePriceCents ?? 0,
    availableStock: kit.availableStock,
    image: toImage(kit.imageKey),
    pieces: pieces.map((piece) => ({
      role: piece.role,
      name: piece.name,
      image: toImage(piece.imageKey),
    })),
  }
})
