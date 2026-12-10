import 'server-only'

// The database client: one shared pg Pool and the Drizzle instance on top of it. Only
// server-only modules import this file (design D3.2; ESLint enforces it).
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { env } from '@/lib/env'
import * as schema from './schema'

/**
 * Time limits of every connection of the pool (audit 2026-12-09, O01). Postgres cancels a statement
 * after `statementMs`, lock waits included, and closes a session left inside a transaction for
 * `idleInTransactionMs`. A dead network is found by TCP keepalive, which starts probing after
 * `keepAliveDelayMs` of silence and then closes the socket, so the pool drops that connection. The longest
 * legitimate wait is a race test's 10 s at a lock (src/test/race.ts); migrations open their own connection
 * (src/db/migrate.ts) and have none of these limits.
 *
 * No client `query_timeout`: when it fires inside a transaction, Drizzle gives the connection back with
 * `release()` and pg leaves the socket open, so the pool could lend a connection still inside the failed
 * transaction (pg/lib/client.js, drizzle-orm/node-postgres/session.js).
 */
export const DB_TIMEOUTS = {
  statementMs: 20_000,
  idleInTransactionMs: 60_000,
  keepAliveDelayMs: 10_000,
}

/** Keeps one pool across dev hot reloads, which re-evaluate this module on every change. */
const globalForDb = globalThis as typeof globalThis & { marketplacePool?: Pool }

/**
 * The app's one Postgres connection pool (max 10 connections). Exported for the few places
 * that need raw SQL or a health probe; everything else uses `db`.
 */
export const pool: Pool =
  globalForDb.marketplacePool ??
  new Pool({
    connectionString: env.databaseUrl,
    max: 10,
    // Fail fast when Postgres is unreachable instead of queueing requests forever.
    connectionTimeoutMillis: 5_000,
    // Notice a connection whose other end is gone. Without it a query could wait forever, and with
    // it the routine that expires the orders (features/orders/server/expire.ts).
    keepAlive: true,
    keepAliveInitialDelayMillis: DB_TIMEOUTS.keepAliveDelayMs,
    statement_timeout: DB_TIMEOUTS.statementMs,
    idle_in_transaction_session_timeout: DB_TIMEOUTS.idleInTransactionMs,
  })

if (!globalForDb.marketplacePool) {
  // An idle connection that breaks (Postgres restarted, network blip) emits 'error' on the
  // pool. Without a listener Node would crash the whole server; log it and let the pool
  // reconnect on the next query.
  pool.on('error', (error) => console.error('[db] idle connection error:', error.message))
  globalForDb.marketplacePool = pool
}

/** Typed Drizzle client: camelCase in TypeScript, snake_case in Postgres. */
export const db = drizzle(pool, { schema, casing: 'snake_case' })

/** What `db.transaction()` gives: writes through it happen all together or not at all. */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
