// Integration test for runMigrations: two app copies booting together must not race
// (Review Focus 2). Runs against a fresh, empty database of its own.
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { adminUrl, checkoutId, databaseUrl } from '@/test/database'
import { runMigrations } from './migrate'

const name = `marketplace_migrate_test_${checkoutId}`
const url = databaseUrl(name)

/** Runs one SQL statement on the maintenance database. */
async function admin(sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: adminUrl })
  await client.connect()
  try {
    await client.query(sql)
  } finally {
    await client.end()
  }
}

/** Runs a query on the test database and returns its rows. */
async function query<T extends pg.QueryResultRow>(sql: string): Promise<T[]> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    return (await client.query<T>(sql)).rows
  } finally {
    await client.end()
  }
}

/** Number of migrations committed in src/db/migrations (from Drizzle's journal). */
function committedMigrations(): number {
  const journal = path.join(process.cwd(), 'src/db/migrations/meta/_journal.json')
  return (JSON.parse(fs.readFileSync(journal, 'utf8')) as { entries: unknown[] }).entries.length
}

/**
 * Creating and dropping a database makes Postgres write every changed file to disk first, also those
 * of the other tests, which empty their tables before each case: over 10 s on a slow disk.
 */
const DATABASE_TIMEOUT_MS = 60_000

describe('runMigrations', () => {
  beforeAll(async () => {
    await admin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
    await admin(`CREATE DATABASE ${name}`)
  }, DATABASE_TIMEOUT_MS)

  afterAll(async () => {
    await admin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
  }, DATABASE_TIMEOUT_MS)

  it('applies each migration exactly once when two copies run at the same time', async () => {
    await expect(Promise.all([runMigrations(url), runMigrations(url)])).resolves.toBeDefined()

    const [table] = await query<{ name: string | null }>(
      `SELECT to_regclass('public.rate_limits')::text AS name`,
    )
    expect(table?.name).toBe('rate_limits')

    const rows = await query<{ hash: string; times: string }>(
      `SELECT hash, count(*) AS times FROM drizzle.__drizzle_migrations GROUP BY hash`,
    )
    expect(rows).toHaveLength(committedMigrations())
    expect(rows.every((row) => Number(row.times) === 1)).toBe(true)
  })

  it('is a no-op when everything is applied', async () => {
    await runMigrations(url)
    const [row] = await query<{ total: string }>(
      `SELECT count(*) AS total FROM drizzle.__drizzle_migrations`,
    )
    expect(Number(row?.total)).toBe(committedMigrations())
  })
})
