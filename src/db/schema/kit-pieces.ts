// Table `kit_pieces`: which items make up a kit, one unit of each per kit. The
// composite foreign keys make the database itself refuse a piece from another game server, a kit
// used as a piece, or an item used as the kit: `kit_kind` and `piece_kind` are fixed columns that
// only exist so the keys can point at items(id, game_server_id, kind).
import { sql } from 'drizzle-orm'
import { check, foreignKey, index, integer, pgEnum, pgTable, primaryKey } from 'drizzle-orm/pg-core'
import { itemKind, items } from './items'

/** What the piece is inside the kit, shown as Roupa, Chapéu, Arma. */
export const kitPieceRole = pgEnum('kit_piece_role', ['outfit', 'hat', 'weapon'])

/** Links a kit to its pieces, in `sortOrder`. Deleting a kit removes its links, not the pieces. */
export const kitPieces = pgTable(
  'kit_pieces',
  {
    kitId: integer().notNull(),
    pieceId: integer().notNull(),
    gameServerId: integer().notNull(),
    kitKind: itemKind().notNull().default('kit'),
    pieceKind: itemKind().notNull().default('item'),
    role: kitPieceRole().notNull(),
    sortOrder: integer().notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.kitId, table.pieceId] }),
    // "Which kits use this piece?" (selling a piece lowers those kits' stock).
    index('kit_pieces_piece_idx').on(table.pieceId),
    foreignKey({
      name: 'kit_pieces_kit_fk',
      columns: [table.kitId, table.gameServerId, table.kitKind],
      foreignColumns: [items.id, items.gameServerId, items.kind],
    }).onDelete('cascade'),
    foreignKey({
      name: 'kit_pieces_piece_fk',
      columns: [table.pieceId, table.gameServerId, table.pieceKind],
      foreignColumns: [items.id, items.gameServerId, items.kind],
    }),
    check('kit_pieces_kit_kind_is_kit', sql`kit_kind = 'kit'`),
    check('kit_pieces_piece_kind_is_item', sql`piece_kind = 'item'`),
  ],
)
