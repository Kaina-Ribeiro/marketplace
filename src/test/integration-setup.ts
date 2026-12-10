// Vitest globalSetup of the integration lane: recreates this checkout's empty test database
// (`marketplace_test_<checkout id>`), applies every migration to it and sets APP_ENV and DATABASE_URL before
// any test file loads. Image tests use this checkout's own bucket (`marketplace-test-<checkout id>`) on the
// local storage, created by the tests. Both are deleted at the end.
import pg from 'pg'
import { runMigrations } from '@/db/migrate'
import { adminUrl, checkoutId, databaseUrl } from './database'

const testDatabase = `marketplace_test_${checkoutId}`

/** Runs each statement on the maintenance database. */
async function admin(...statements: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: adminUrl })
  await client.connect()
  try {
    for (const statement of statements) await client.query(statement)
  } finally {
    await client.end()
  }
}

/** Runs once before the integration lane; what it returns runs once after it. */
export default async function setup(): Promise<() => Promise<void>> {
  const drop = `DROP DATABASE IF EXISTS ${testDatabase} WITH (FORCE)`
  await admin(drop, `CREATE DATABASE ${testDatabase}`)
  const url = databaseUrl(testDatabase)
  await runMigrations(url)
  process.env.APP_ENV = 'local'
  process.env.DATABASE_URL = url
  process.env.S3_BUCKET = `marketplace-test-${checkoutId}`
  return async () => {
    await admin(drop)
    // Loaded here because it reads the environment set above.
    const { deleteTestBucket } = await import('./storage')
    await deleteTestBucket()
  }
}
