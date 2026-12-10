// Table `users`: one row per person who logs in (buyer, seller or owner). Better Auth's `user`
// model plus `role`; the linked Discord and Google accounts are in `accounts`, the logins in
// `sessions`.
import { sql } from 'drizzle-orm'
import { boolean, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'

/** Who the account is: `buyer` (default), `seller` (Lumi) or `owner` (the store owner). */
export const userRole = pgEnum('user_role', ['buyer', 'seller', 'owner'])

/**
 * People who log in. `name` is the display name, `image` the avatar URL (the product spec `avatarUrl`).
 * `email` is a real address only when the provider verified it; otherwise it is a placeholder
 * (src/features/auth/domain/profile.ts). `role` never comes from a login or a request.
 */
export const users = pgTable('users', {
  id: text()
    .primaryKey()
    .default(sql`gen_random_uuid()::text`),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  role: userRole().notNull().default('buyer'),
  /** When the owner deactivated the account: it has no login until it is reactivated. Nobody is deleted. */
  deactivatedAt: timestamp({ withTimezone: true }),
  ...timestamps,
})
