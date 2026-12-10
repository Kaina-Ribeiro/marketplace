// Column helpers shared by the table files. Not a table: src/db/schema/index.ts does not
// re-export it.
import { timestamp } from 'drizzle-orm/pg-core'

/** `created_at` and `updated_at` (UTC); Drizzle refreshes `updated_at` on every update. */
export const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}
