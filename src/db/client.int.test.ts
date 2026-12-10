// Integration tests for the shared pool: every connection it opens carries the time limits (audit
// 2026-12-09, O01), so a stuck query or a forgotten transaction never holds a connection forever.
import { describe, expect, it } from 'vitest'
import { DB_TIMEOUTS, pool } from './client'

describe('the pool', () => {
  it('opens connections with a statement and an idle-in-transaction limit', async () => {
    const { rows } = await pool.query<{ statement: string; idle: string }>(
      `SELECT current_setting('statement_timeout') AS statement,
              current_setting('idle_in_transaction_session_timeout') AS idle`,
    )
    expect(rows[0]).toEqual({ statement: '20s', idle: '1min' })
  })

  it('probes a silent connection after 10 s, and has no client query_timeout', () => {
    expect(pool.options.keepAliveInitialDelayMillis).toBe(DB_TIMEOUTS.keepAliveDelayMs)
    // A client timeout inside a transaction could lend a connection still inside it (see client.ts).
    expect(pool.options.query_timeout).toBeUndefined()
  })
})
