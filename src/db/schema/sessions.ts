// Table `sessions`: who is logged in. Better Auth's `session` model; the browser holds only the
// signed token, so deleting a row logs that browser out at once.
import { sql } from 'drizzle-orm'
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'
import { users } from './users'

/**
 * Login sessions, valid until `expiresAt`. Better Auth needs the `ipAddress` and `userAgent`
 * columns to exist; the store keeps neither, so both are always null
 * (src/features/auth/server/auth.ts).
 */
export const sessions = pgTable(
  'sessions',
  {
    id: text()
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    token: text().notNull().unique(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    ...timestamps,
  },
  (table) => [index('sessions_user_id_index').on(table.userId)],
)
