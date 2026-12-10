// Integration tests for the Postgres rate limiter: window, reset, parallel bursts
// (Review Focus 4), pruning, and which client IP header is trusted.
import { beforeEach, describe, expect, it } from 'vitest'
import { pool } from '@/db/client'
import { clientIpFrom, hit, pruneRateLimits } from './rate-limit'

beforeEach(async () => {
  await pool.query('DELETE FROM rate_limits')
})

describe('hit', () => {
  const limit = { name: 'test', max: 2, windowSec: 60 }

  it('allows max attempts per window and counts each visitor apart', async () => {
    expect(await hit(limit, 'a')).toBe(true)
    expect(await hit(limit, 'a')).toBe(true)
    expect(await hit(limit, 'a')).toBe(false)
    expect(await hit(limit, 'b')).toBe(true)
  })

  it('starts a new window once the old one is over', async () => {
    await hit(limit, 'a')
    await hit(limit, 'a')
    await pool.query(
      `UPDATE rate_limits SET reset_at = now() - interval '1 second' WHERE key = 'test:a'`,
    )
    expect(await hit(limit, 'a')).toBe(true)
    const { rows } = await pool.query<{ hits: number }>(
      `SELECT hits FROM rate_limits WHERE key = 'test:a'`,
    )
    expect(rows[0]?.hits).toBe(1)
  })

  it('allows exactly max attempts out of a parallel burst', async () => {
    const burst = { name: 'burst', max: 5, windowSec: 60 }
    const results = await Promise.all(Array.from({ length: 10 }, () => hit(burst, 'a')))
    expect(results.filter(Boolean)).toHaveLength(5)
  })
})

describe('pruneRateLimits', () => {
  it('deletes counters that expired more than a day ago', async () => {
    await pool.query(`
      INSERT INTO rate_limits (key, hits, reset_at, updated_at) VALUES
        ('old:a', 1, now() - interval '2 days', now()),
        ('fresh:a', 1, now() + interval '1 minute', now())`)
    expect(await pruneRateLimits()).toBe(1)
    const { rows } = await pool.query<{ key: string }>('SELECT key FROM rate_limits')
    expect(rows.map((row) => row.key)).toEqual(['fresh:a'])
  })
})

describe('clientIpFrom', () => {
  it('trusts X-Real-IP, set by our proxy', () => {
    expect(clientIpFrom(new Headers({ 'x-real-ip': ' 1.1.1.1 ' }))).toBe('1.1.1.1')
  })

  it('takes the last X-Forwarded-For hop (earlier ones can be forged)', () => {
    expect(clientIpFrom(new Headers({ 'x-forwarded-for': '9.9.9.9, 2.2.2.2' }))).toBe('2.2.2.2')
  })

  it('prefers X-Real-IP when both are present', () => {
    const headers = new Headers({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9, 2.2.2.2' })
    expect(clientIpFrom(headers)).toBe('1.1.1.1')
  })

  it('falls back to "local" without any header', () => {
    expect(clientIpFrom(new Headers())).toBe('local')
  })
})
