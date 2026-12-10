// Table `verifications`: the pending logins (the OAuth `state` sent to Discord or Google), valid
// for 10 minutes and deleted when the person comes back. Better Auth's `verification` model.
import { sql } from 'drizzle-orm'
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'

/** One-time values waiting for their answer, looked up by `identifier`. */
export const verifications = pgTable(
  'verifications',
  {
    id: text()
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index('verifications_identifier_index').on(table.identifier)],
)
