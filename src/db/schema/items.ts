// Table `items`: everything on sale, single items and kits (`kind`). Each belongs to one game
// server, and its slug is unique only inside that game server. A kit has no stock
// of its own: its available stock and its separate price are computed from its
// pieces (src/features/catalog/server/queries.ts), never stored.
import { sql } from 'drizzle-orm'
import { boolean, check, integer, jsonb, pgEnum, pgTable, text, unique } from 'drizzle-orm/pg-core'
import { categories } from './categories'
import { timestamps } from './columns'
import { gameServers } from './game-servers'
import { sellers } from './sellers'

/** `item` (sold by itself, may be a kit piece) or `kit` (made of items, see `kit_pieces`). */
export const itemKind = pgEnum('item_kind', ['item', 'kit'])

/** Item quality from the game; drives the colour of the name and the ring. A fixed list. */
export const itemQuality = pgEnum('item_quality', ['common', 'rare', 'excellent', 'epic'])

/** One attribute line on the item page, e.g. `{ label: 'Ataque', value: '+120' }`. */
export type ItemAttribute = { label: string; value: string }

/** Items and kits on sale. Money in whole cents; `imageKey` comes from saveImage(). */
export const items = pgTable(
  'items',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    kind: itemKind().notNull().default('item'),
    gameServerId: integer()
      .notNull()
      .references(() => gameServers.id),
    sellerId: integer()
      .notNull()
      .references(() => sellers.id),
    categoryId: integer()
      .notNull()
      .references(() => categories.id),
    name: text().notNull(),
    slug: text().notNull(),
    quality: itemQuality().notNull(),
    /** "Nv. 4" for pearls and other items with a level; empty otherwise. */
    level: integer(),
    attributes: jsonb().$type<ItemAttribute[]>().notNull().default([]),
    /** How it is sold, as shown: "pacote com 1.000", "unidade". */
    saleUnit: text(),
    priceCents: integer().notNull(),
    /** Units left. Always 0 on a kit: the kit's stock is the lowest stock among its pieces. */
    stock: integer().notNull().default(0),
    imageKey: text(),
    active: boolean().notNull().default(true),
    /** Place the owner picked in the "Mais vendidos" ranking until there are sales. */
    rankingPosition: integer(),
    ...timestamps,
  },
  (table) => [
    unique('items_game_server_slug_unique').on(table.gameServerId, table.slug),
    // Target of the kit_pieces foreign keys: lets the database check that a kit piece is an
    // `item` of the kit's own game server.
    unique('items_id_game_server_kind_unique').on(table.id, table.gameServerId, table.kind),
    check('items_price_cents_not_negative', sql`price_cents >= 0`),
    check('items_stock_not_negative', sql`stock >= 0`),
    check('items_kit_has_no_stock', sql`kind = 'item' OR stock = 0`),
    check('items_ranking_position_positive', sql`ranking_position IS NULL OR ranking_position > 0`),
    check('items_level_positive', sql`level IS NULL OR level > 0`),
  ],
)
