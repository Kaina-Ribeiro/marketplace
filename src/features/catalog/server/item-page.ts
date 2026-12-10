import 'server-only'

// Reads of the item page (`/item/[slug]`) and the kit page (`/kit/[slug]`), task 1.6. Each takes
// the game server from getCurrentGameServer(). `null` means the address answers 404.
import { and, eq, ne } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '@/db/client'
import { categories, items, sellers } from '@/db/schema'
import { getRatings } from '@/features/reviews/server/queries'
import type { Attribute, PieceRole, Quality } from '../domain/card'
import type { Rating } from '../domain/numbers'
import { bestSellersFirst } from './catalog'
import { onSale, readCards, toImage, type CatalogCard, type CatalogImage } from './cards'
import { weekNumbers } from './numbers'
import { findItemBySlug } from './queries'

/** One piece on the kit page. */
export type ItemPagePiece = {
  id: number
  role: PieceRole
  name: string
  quality: Quality
  level: number | null
  attributes: Attribute[]
  image: CatalogImage | null
}

/** What the item and kit pages show. */
export type ItemPage = {
  id: number
  kind: 'item' | 'kit'
  slug: string
  name: string
  quality: Quality
  level: number | null
  attributes: Attribute[]
  saleUnit: string | null
  priceCents: number
  /** Units that can be bought now (a kit: its scarcest piece); 0 shows "Esgotado". */
  availableStock: number
  /** A kit's pieces bought one by one; null for an item. */
  separatePriceCents: number | null
  category: { slug: string; name: string }
  sellerName: string
  /** Null while nobody reviewed it. */
  rating: Rating | null
  /** Units sold in the last 7 days; null when there is none to show (numbers.ts). */
  weeklySales: number | null
  image: CatalogImage | null
  /** A kit's pieces in display order; empty for an item. */
  pieces: ItemPagePiece[]
}

/** How many other items the last row shows (Kit.dc.html draws 4). */
const MORE_ITEMS = 4

/** What a slug looks like; anything else is a 404 without asking the database. */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * The active item or kit with this slug, or null when there is none, when it is inactive, or when
 * it is the other kind (a kit under `/item/` is a 404, not a redirect). `any` takes both, for the checkout.
 * Memoized per request: the page and its metadata share one read.
 */
export const getItemPage = cache(
  async (
    gameServerId: number,
    kind: 'item' | 'kit' | 'any',
    slug: string,
  ): Promise<ItemPage | null> => {
    if (!SLUG.test(slug)) return null
    const item = await findItemBySlug(gameServerId, slug)
    if (!item || !item.active || (kind !== 'any' && item.kind !== kind)) return null
    const [names] = await db
      .select({
        categorySlug: categories.slug,
        categoryName: categories.name,
        sellerName: sellers.name,
      })
      .from(categories)
      .innerJoin(sellers, eq(sellers.id, item.sellerId))
      .where(eq(categories.id, item.categoryId))
    if (!names) return null
    const ratings = await getRatings([item.id])
    return {
      id: item.id,
      kind: item.kind,
      slug: item.slug,
      name: item.name,
      quality: item.quality,
      level: item.level,
      attributes: item.attributes,
      saleUnit: item.saleUnit,
      priceCents: item.priceCents,
      availableStock: item.availableStock,
      separatePriceCents: item.separatePriceCents,
      category: { slug: names.categorySlug, name: names.categoryName },
      sellerName: names.sellerName,
      rating: ratings.get(item.id) ?? null,
      weeklySales: weekNumbers(item.slug)?.sales ?? null,
      image: toImage(item.imageKey),
      pieces: item.pieces.map((piece) => ({
        id: piece.id,
        role: piece.role,
        name: piece.name,
        quality: piece.quality,
        level: piece.level,
        attributes: piece.attributes,
        image: toImage(piece.imageKey),
      })),
    }
  },
)

/**
 * The page of every active item and kit of the game server, sold out too (its page still answers): the
 * sitemap (audit 2026-12-09, E04). A hidden one has no page, so it is left out.
 */
export async function getItemPaths(
  gameServerId: number,
): Promise<{ kind: 'item' | 'kit'; slug: string }[]> {
  return db
    .select({ kind: items.kind, slug: items.slug })
    .from(items)
    .where(and(eq(items.gameServerId, gameServerId), eq(items.active, true)))
    .orderBy(items.kind, items.slug)
}

/**
 * The other items at the end of the page: up to 4 of the same category (`categoryName` titles the
 * row); when the category has nothing else on sale, the 4 best sellers (`categoryName` null).
 */
export async function getMoreItems(
  gameServerId: number,
  item: Pick<ItemPage, 'id' | 'category'>,
): Promise<{ categoryName: string | null; cards: CatalogCard[] }> {
  const others = and(onSale(gameServerId), ne(items.id, item.id))
  const same = await readCards(
    and(others, eq(categories.slug, item.category.slug)),
    bestSellersFirst,
    MORE_ITEMS,
  )
  const rows = same.length > 0 ? same : await readCards(others, bestSellersFirst, MORE_ITEMS)
  return {
    categoryName: same.length > 0 ? item.category.name : null,
    cards: rows.map((entry) => entry.card),
  }
}
