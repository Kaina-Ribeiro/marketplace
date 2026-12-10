import 'server-only'

// The item card as every list shows it, read from the database: the home's showcase and ranking
// (home.ts), the catalog (catalog.ts) and the row of other items on an item page (item-page.ts).
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import { categories, items, kitPieces, sellers } from '@/db/schema'
import { imageUrl } from '@/features/media/server/images'
import { getRatings } from '@/features/reviews/server/queries'
import type { Attribute, PieceRole, Quality } from '../domain/card'
import type { Rating } from '../domain/numbers'
import { availableStockSql, separatePriceCentsSql } from './queries'

/** The two same-site URLs of a stored image. */
export type CatalogImage = { thumb: string; full: string }

/** One item card: the showcase, the catalog, the row of other items (and a ranking row's base). */
export type CatalogCard = {
  id: number
  kind: 'item' | 'kit'
  slug: string
  name: string
  quality: Quality
  level: number | null
  saleUnit: string | null
  attributes: Attribute[]
  priceCents: number
  /** Units that can be bought now (a kit: its scarcest piece). Always above 0 here. */
  availableStock: number
  /** A kit's pieces bought one by one, when they cost more than the kit; null otherwise. */
  separatePriceCents: number | null
  category: { slug: string; name: string }
  sellerName: string
  /** A kit's piece roles in display order; empty for an item. */
  pieceRoles: PieceRole[]
  /** Null while nobody reviewed it. */
  rating: Rating | null
  image: CatalogImage | null
}

/** The URLs of a stored image, or null without one. */
export const toImage = (key: string | null): CatalogImage | null =>
  key ? { thumb: imageUrl(key, 'thumb'), full: imageUrl(key, 'full') } : null

/** Active, of this game server, and with at least one unit to buy now. */
export const onSale = (gameServerId: number) =>
  and(eq(items.gameServerId, gameServerId), eq(items.active, true), sql`${availableStockSql} > 0`)

const cardColumns = {
  id: items.id,
  kind: items.kind,
  slug: items.slug,
  name: items.name,
  quality: items.quality,
  level: items.level,
  saleUnit: items.saleUnit,
  attributes: items.attributes,
  priceCents: items.priceCents,
  imageKey: items.imageKey,
  rankingPosition: items.rankingPosition,
  availableStock: availableStockSql,
  separatePriceCents: separatePriceCentsSql,
  categorySlug: categories.slug,
  categoryName: categories.name,
  sellerName: sellers.name,
}

/** The cards matching `where`, in the order given, with each one's rating and each kit's piece roles. */
export async function readCards(where: SQL | undefined, orderBy: SQL[], limit?: number) {
  const query = db
    .select(cardColumns)
    .from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .innerJoin(sellers, eq(sellers.id, items.sellerId))
    .where(where)
    .orderBy(...orderBy)
  const rows = await (limit === undefined ? query : query.limit(limit))

  const ratings = await getRatings(rows.map((row) => row.id))
  const kitIds = rows.filter((row) => row.kind === 'kit').map((row) => row.id)
  const roles = new Map<number, PieceRole[]>()
  if (kitIds.length > 0) {
    const pieces = await db
      .select({ kitId: kitPieces.kitId, role: kitPieces.role })
      .from(kitPieces)
      .where(inArray(kitPieces.kitId, kitIds))
      .orderBy(asc(kitPieces.sortOrder), asc(kitPieces.pieceId))
    for (const piece of pieces)
      roles.set(piece.kitId, [...(roles.get(piece.kitId) ?? []), piece.role])
  }

  return rows.map((row) => ({
    card: {
      id: row.id,
      kind: row.kind,
      slug: row.slug,
      name: row.name,
      quality: row.quality,
      level: row.level,
      saleUnit: row.saleUnit,
      attributes: row.attributes,
      priceCents: row.priceCents,
      availableStock: row.availableStock,
      // The card strikes it through, as the price before the kit's.
      separatePriceCents:
        (row.separatePriceCents ?? 0) > row.priceCents ? row.separatePriceCents : null,
      category: { slug: row.categorySlug, name: row.categoryName },
      sellerName: row.sellerName,
      pieceRoles: roles.get(row.id) ?? [],
      rating: ratings.get(row.id) ?? null,
      image: toImage(row.imageKey),
    } satisfies CatalogCard,
    rankingPosition: row.rankingPosition,
  }))
}
