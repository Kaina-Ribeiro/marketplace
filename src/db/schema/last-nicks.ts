// Table `last_nicks`: the last nick each buyer used in each game server, which fills in
// the next checkout there. The nick of a purchase is in `orders`.
import { sql } from 'drizzle-orm'
import { check, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'
import { gameServers } from './game-servers'
import { users } from './users'

/** One row per person and game server. */
export const lastNicks = pgTable(
  'last_nicks',
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    gameServerId: integer()
      .notNull()
      .references(() => gameServers.id),
    nick: text().notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.gameServerId] }),
    check('last_nicks_nick_trimmed', sql`nick <> '' AND nick !~ '^[[:space:]]|[[:space:]]$'`),
  ],
)
