// Table `game_servers`: the Orbelia servers the store sells on (v1 has only
// "Orbelia Clássico"). Every item belongs to one; the current one comes from getCurrentGameServer().
import { boolean, integer, pgTable, text } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'

/** Orbelia game servers. `sortOrder` orders them in a future switch screen. */
export const gameServers = pgTable('game_servers', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  active: boolean().notNull().default(true),
  sortOrder: integer().notNull().default(0),
  ...timestamps,
})
