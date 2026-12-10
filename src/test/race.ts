// Test helpers for races: make several calls meet at the same locked rows, so the test does not
// depend on luck. Integration tests only.
import { sql } from 'drizzle-orm'
import type { PoolClient } from 'pg'
import { db, pool } from '@/db/client'

/**
 * How long the calls have to reach the lock. Some work before it (a photo is encoded and stored), which
 * takes over a second on a busy machine. Less than `testTimeout` (vitest.config.ts), so a race that
 * cannot happen fails here, where everything it started is waited for.
 */
const REACH_LOCK_MS = 10_000

/** How many connections of this database are waiting for a lock. */
async function waitingForLock(): Promise<number> {
  const { rows } = await db.execute<{ waiting: number }>(
    sql`SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
  )
  return rows[0]!.waiting
}

/**
 * Takes locks with `lock` in a transaction, starts every call, waits until all of them wait for a lock
 * in Postgres, does `meanwhile`, then commits. Returns each call's result.
 *
 * Whatever goes wrong, it ends only after its transaction and every call did: what it left running
 * would meet the next test, which empties the same tables (a deadlock, reported far from its cause).
 */
export async function whileLocked<T>(
  lock: (holder: PoolClient) => Promise<unknown>,
  calls: (() => Promise<T>)[],
  meanwhile: () => Promise<void> = async () => {},
): Promise<T[]> {
  const holder = await pool.connect()
  let running: Promise<T>[] = []
  let ended = 0
  let waiting = 0
  try {
    await holder.query('BEGIN')
    await lock(holder)
    // `async`: a Drizzle query is not a promise, and would run again each time it is awaited.
    running = calls.map(async (call) => call())
    const end = () => (ended += 1)
    for (const call of running) call.then(end, end)
    const deadline = Date.now() + REACH_LOCK_MS
    // A call that already ended will never wait: stop there, its error says more than a timeout.
    while (waiting < calls.length && ended === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      waiting = await waitingForLock()
    }
    if (waiting === calls.length) await meanwhile()
  } finally {
    await holder.query('COMMIT')
    await Promise.allSettled(running)
    holder.release()
  }
  const results = await Promise.all(running)
  if (waiting < calls.length) {
    throw new Error(`Only ${waiting} of ${calls.length} calls waited for the lock: not a race.`)
  }
  return results
}

/** Locks the rows of `table` with these ids, and lets the calls race for them. */
export function race<T>(
  table: 'orders' | 'items' | 'users' | 'settings' | 'game_servers',
  ids: readonly (number | string)[],
  calls: (() => Promise<T>)[],
): Promise<T[]> {
  return whileLocked(
    (holder) =>
      holder.query(`SELECT 1 FROM ${table} WHERE id = ANY($1) ORDER BY id FOR UPDATE`, [ids]),
    calls,
  )
}
