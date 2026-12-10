// `pnpm db:migrate`: applies pending migrations to DATABASE_URL (read from .env if present).
// Runs with the `react-server` condition so the 'server-only' import resolves outside Next.js.
import { runMigrations } from '../src/db/migrate'
import { env } from '../src/lib/env'

try {
  await runMigrations(env.databaseUrl)
  console.log('Migrations are up to date.')
} catch (error) {
  console.error('Migration failed:', error)
  process.exitCode = 1
}
