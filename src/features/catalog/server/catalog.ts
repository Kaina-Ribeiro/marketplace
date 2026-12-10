import 'server-only'

// The catalog list (`/itens`, task 1.6): filter, search and order in SQL, always scoped to one
// game server. Like the home, it lists only what can be bought now (its count reads "N itens à
// venda"); a sold-out item keeps its own page, marked "Esgotado".
import { and, asc, desc, eq, sql, type SQL } from 'drizzle-orm'
import { cache } from 'react'
import { categories, items } from '@/db/schema'
import { searchWords, type CatalogFilters, type CatalogSort } from '../domain/filters'
import { onSale, readCards, type CatalogCard } from './cards'

/**
 * Best sellers first. Until orders exist (phase 3) that is the owner's ranking,
 * then everything else in the order it was added.
 */
export const bestSellersFirst: SQL[] = [sql`${items.rankingPosition} ASC NULLS LAST`, asc(items.id)]

const ORDER: Record<CatalogSort, SQL[]> = {
  popular: bestSellersFirst,
  'price-asc': [asc(items.priceCents), asc(items.id)],
  'price-desc': [desc(items.priceCents), asc(items.id)],
}

/**
 * The text a search looks into: item name and category name, lower case and without accents (the
 * same rule as `searchWords`, so both sides of the comparison agree).
 */
const searchText = sql`regexp_replace(
  lower(normalize(${items.name} || ' ' || ${categories.name}, NFD)), '[\\u0300-\\u036f]', '', 'g')`

// Memoized per request, on plain values: the page and its metadata share one read.
const readCatalog = cache(
  async (
    gameServerId: number,
    category: CatalogFilters['category'],
    quality: CatalogFilters['quality'],
    search: string,
    sort: CatalogSort,
  ): Promise<CatalogCard[]> => {
    const where = and(
      onSale(gameServerId),
      category ? eq(categories.slug, category) : undefined,
      quality ? eq(items.quality, quality) : undefined,
      // strpos, not LIKE: "%" and "_" are just characters of the search.
      ...searchWords(search).map((word) => sql`strpos(${searchText}, ${word}) > 0`),
    )
    return (await readCards(where, ORDER[sort])).map((entry) => entry.card)
  },
)

/** The cards on sale that match every filter, in the order asked. */
export function getCatalog(gameServerId: number, filters: CatalogFilters): Promise<CatalogCard[]> {
  const { category, quality, search, sort } = filters
  return readCatalog(gameServerId, category, quality, search, sort)
}
