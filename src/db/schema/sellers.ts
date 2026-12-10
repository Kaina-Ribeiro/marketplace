// Table `sellers`: who lists and delivers items (v1: only Lumi). A seller may be linked to one
// login account; the link is optional so the profile can exist before that person first logs in.
import { boolean, integer, pgTable, text } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'
import { users } from './users'

/** Seller profiles. `userId` is unique: one account is at most one seller. */
export const sellers = pgTable('sellers', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  userId: text()
    .unique('sellers_user_id_unique')
    .references(() => users.id, { onDelete: 'set null' }),
  active: boolean().notNull().default(true),
  ...timestamps,
})
