import 'server-only'

// Catalog reads. Every function takes the game server as a required argument (design D11.2):
// pages get it from getCurrentGameServer(), so an item list without a game server cannot compile.
// A kit's stock and separate price are computed here from its pieces, never stored.
import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { items, kitPieces } from '@/db/schema'

/** What a kit piece is inside the kit (shown as Roupa, Chapéu, Arma). */
export type KitPieceRole = (typeof kitPieces.role.enumValues)[number]

/** One piece of a kit, as the kit page shows it. */
export type KitPiece = {
  id: number
  name: string
  slug: string
  role: KitPieceRole
  quality: (typeof items.quality.enumValues)[number]
  level: number | null
  attributes: (typeof items.$inferSelect)['attributes']
  priceCents: number
  stock: number
  /** Hidden from the shop, the piece is still sold inside the kit. */
  active: boolean
  imageKey: string | null
}

/** An item or kit with what the shop shows: stock left and, for a kit, its pieces. */
export type CatalogItem = {
  id: number
  kind: (typeof items.kind.enumValues)[number]
  gameServerId: number
  sellerId: number
  categoryId: number
  name: string
  slug: string
  quality: (typeof items.quality.enumValues)[number]
  level: number | null
  attributes: (typeof items.$inferSelect)['attributes']
  saleUnit: string | null
  priceCents: number
  imageKey: string | null
  active: boolean
  rankingPosition: number | null
  /** Units that can be bought now: the item's stock, or for a kit the lowest piece stock. */
  availableStock: number
  /** A kit's pieces bought one by one ("Separado R$ 90,00"); `null` for an item. */
  separatePriceCents: number | null
  /** A kit's pieces in display order; empty for an item. */
  pieces: KitPiece[]
}

// The two expressions below are written in plain SQL on purpose: inside a select from one table,
// Drizzle renders `${items.id}` as a bare "id", which a subquery would resolve to the piece's id.
// They expect the outer table to be `items` under its own name (no alias).

/**
 * Units of `items` that can be bought now. A kit needs one unit of each piece, so it has as many
 * as its scarcest piece; a kit without pieces has none. Inactive pieces still count: a piece can
 * be hidden from the shop and still be sold inside its kit.
 */
export const availableStockSql = sql<number>`CASE WHEN "items"."kind" = 'kit' THEN COALESCE((
    SELECT min(piece.stock) FROM kit_pieces kp
    JOIN items piece ON piece.id = kp.piece_id
    WHERE kp.kit_id = "items"."id"
  ), 0) ELSE "items"."stock" END`.mapWith(Number)

/** Sum of a kit's piece prices in cents ("Separado"); NULL for an item. */
export const separatePriceCentsSql = sql<number | null>`CASE WHEN "items"."kind" = 'kit' THEN (
    SELECT COALESCE(sum(piece.price_cents), 0)::integer FROM kit_pieces kp
    JOIN items piece ON piece.id = kp.piece_id
    WHERE kp.kit_id = "items"."id"
  ) END`.mapWith((value) => (value === null ? null : Number(value)))

/** The pieces of kit `kitId`, in display order. */
export async function kitPiecesOf(kitId: number): Promise<KitPiece[]> {
  return db
    .select({
      id: items.id,
      name: items.name,
      slug: items.slug,
      role: kitPieces.role,
      quality: items.quality,
      level: items.level,
      attributes: items.attributes,
      priceCents: items.priceCents,
      stock: items.stock,
      active: items.active,
      imageKey: items.imageKey,
    })
    .from(kitPieces)
    .innerJoin(items, eq(items.id, kitPieces.pieceId))
    .where(eq(kitPieces.kitId, kitId))
    .orderBy(asc(kitPieces.sortOrder), asc(items.id))
}

/**
 * The item or kit with this slug in this game server, active or not (callers decide what an
 * inactive item means for them), or `null`. A slug only identifies an item together with its
 * game server (design D11.4).
 */
export async function findItemBySlug(
  gameServerId: number,
  slug: string,
): Promise<CatalogItem | null> {
  const [row] = await db
    .select({
      id: items.id,
      kind: items.kind,
      gameServerId: items.gameServerId,
      sellerId: items.sellerId,
      categoryId: items.categoryId,
      name: items.name,
      slug: items.slug,
      quality: items.quality,
      level: items.level,
      attributes: items.attributes,
      saleUnit: items.saleUnit,
      priceCents: items.priceCents,
      imageKey: items.imageKey,
      active: items.active,
      rankingPosition: items.rankingPosition,
      availableStock: availableStockSql,
      separatePriceCents: separatePriceCentsSql,
    })
    .from(items)
    .where(and(eq(items.gameServerId, gameServerId), eq(items.slug, slug)))
    .limit(1)
  if (!row) return null
  const pieces = row.kind === 'kit' ? await kitPiecesOf(row.id) : []
  return { ...row, pieces }
}
