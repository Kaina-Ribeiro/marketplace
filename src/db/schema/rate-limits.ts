// Table `rate_limits`: one fixed-window counter per limit name and visitor (src/lib/rate-limit.ts).
// Schema files import nothing from src/lib and no 'server-only': drizzle-kit loads them
// outside Next.js.
import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

/** Attempts counted per `<limit name>:<visitor>` key until `resetAt`. */
export const rateLimits = pgTable('rate_limits', {
  key: text().primaryKey(),
  hits: integer().notNull(),
  resetAt: timestamp({ withTimezone: true }).notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})
