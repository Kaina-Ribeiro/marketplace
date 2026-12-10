// Table `accounts`: how a user logs in, one row per linked Discord or Google account (plus one
// `credential` row per seed account, the demo login). Better Auth's `account` model.
import { sql } from 'drizzle-orm'
import { index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'
import { users } from './users'

/**
 * Linked login accounts. `accountId` is the person's id at `providerId` (`discord`, `google`, or
 * the user's own id for `credential`); the pair is unique, so one Discord account is one user.
 * Better Auth needs the token columns to exist, but the store never calls Discord or Google for a
 * user after the login: they are always null (src/features/auth/server/auth.ts).
 */
export const accounts = pgTable(
  'accounts',
  {
    id: text()
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    /** Password hash of a demo account; null for Discord and Google. */
    password: text(),
    ...timestamps,
  },
  (table) => [
    unique('accounts_provider_account_unique').on(table.providerId, table.accountId),
    index('accounts_user_id_index').on(table.userId),
  ],
)
