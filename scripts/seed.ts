// `pnpm seed`: writes the prototype's demo data (src/features/demo) into DATABASE_URL and the
// image storage (read from .env if present). Safe to run again; refuses APP_ENV=production.
// Needs a migrated database and the storage bucket (`pnpm db:up && pnpm db:migrate`).
// Runs with the `react-server` condition so the 'server-only' import resolves outside Next.js.
import { pool } from '../src/db/client'
import { seedDemo } from '../src/features/demo/server/seed'

try {
  const summary = await seedDemo()
  console.log(
    `Demo data is in place: ${summary.categories} categories, ${summary.items} items, ` +
      `${summary.kits} kit, ${summary.users} accounts, ` +
      `${summary.orders} orders, ${summary.reviews} reviews.`,
  )
} catch (error) {
  console.error('Seed failed:', error)
  process.exitCode = 1
} finally {
  await pool.end()
}
