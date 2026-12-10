import 'server-only'

// Applies pending SQL migrations from src/db/migrations. Called by `pnpm db:migrate`
// (scripts/migrate.ts) and on boot when RUN_MIGRATIONS_ON_BOOT=1 (src/instrumentation.ts).
import path from 'node:path'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'

/**
 * Fixed key of the Postgres advisory lock that serializes migrations. Any constant works as
 * long as every copy of the app uses the same one and nothing else in the database does.
 */
const MIGRATION_LOCK_KEY = 7_204_311_026

/**
 * Applies every pending migration to the database at `databaseUrl`.
 *
 * Several copies of the app may boot at once (a deploy overlapping the old container, two
 * replicas): a session-level advisory lock makes them take turns, so exactly one applies the
 * migrations and the others find nothing left to do. Uses its own short-lived connection, not
 * the app pool, so it also works before the app is fully up.
 */
export async function runMigrations(databaseUrl: string): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 })
  await client.connect()
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY])
    try {
      await migrate(drizzle(client), {
        migrationsFolder: path.join(process.cwd(), 'src/db/migrations'),
      })
    } finally {
      // Ending the session releases the lock anyway; never let a failed unlock hide the
      // migration error.
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => {})
    }
  } finally {
    await client.end()
  }
}
