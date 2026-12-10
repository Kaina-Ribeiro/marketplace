// Playwright globalSetup: writes the demo data into `marketplace_e2e` once the app is up. Playwright
// starts the web server before its globalSetup, so by now the app has booted on the EMPTY
// database and migrated it itself (smoke.spec.ts); the home tests then need the seeded items.
import { execSync } from 'node:child_process'
import pg from 'pg'

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

/**
 * Items the demo data has no example of (catalog.spec.ts). All have no stock, so no list shows
 * them and the demo's counts stay the same: one sold out, one inactive, and one whose attributes
 * are not a list, so its page fails while rendering (a way to see error.tsx for real).
 */
const EXTRA_ITEMS = `
  INSERT INTO items
    (slug, name, quality, price_cents, stock, active, attributes,
     category_id, seller_id, game_server_id)
  SELECT extra.slug, extra.name, 'rare', 100, 0, extra.active, extra.attributes,
         category_id, seller_id, game_server_id
  FROM items, (VALUES
    ('e2e-esgotado', 'Item esgotado', true, '[]'::jsonb),
    ('e2e-inativo', 'Item inativo', false, '[]'::jsonb),
    ('e2e-com-erro', 'Item com erro', true, '5'::jsonb)
  ) AS extra (slug, name, active, attributes)
  WHERE items.slug = 'perola-de-forca-nivel-4'`

const url = `${adminBase}/marketplace_e2e`

/** Runs a command of the repository on the e2e database, and not on the one of the developer's .env. */
export function runOnE2eDatabase(command: string) {
  // A variable already set wins over .env, so the seed goes to the e2e database, never `marketplace`.
  // The password is the one of e2e/login.spec.ts.
  const env = {
    ...process.env,
    APP_ENV: 'local',
    DATABASE_URL: url,
    DEMO_PASSWORD: 'marketplace-e2e',
  }
  execSync(command, { env, stdio: 'inherit' })
}

export default async function seedDatabase() {
  runOnE2eDatabase('pnpm storage:setup && pnpm seed')

  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query(EXTRA_ITEMS)
  } finally {
    await client.end()
  }
}
