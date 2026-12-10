// Test helpers for the integration lane: URLs of throwaway databases on the dev Postgres.
// Test infrastructure may read process.env (the lint rule of D3.6 exempts src/test/).
import { createHash } from 'node:crypto'

/** Server part of the URL (no database name), overridable with DATABASE_URL_ADMIN. */
const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

/**
 * Eight letters and digits that are always the same for this folder and differ in any other. They end
 * the name of everything the tests create on the shared containers, so two worktrees can run them at
 * the same time.
 */
export const checkoutId = createHash('sha256')
  .update(import.meta.dirname.toLowerCase())
  .digest('hex')
  .slice(0, 8)

/** Connection string for database `name` on the test Postgres server. */
export function databaseUrl(name: string): string {
  return `${adminBase}/${name}`
}

/** Connection string of the maintenance database, used to create and drop test databases. */
export const adminUrl = databaseUrl('postgres')
