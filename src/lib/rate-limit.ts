import 'server-only'

// Fixed-window rate limiting in Postgres (design D6.6). One atomic upsert per attempt, so the
// count holds across several copies of the app. No limits are defined here: each feature
// declares its own `RateLimit` constants next to the action they protect.
import { sql } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db, type Transaction } from '@/db/client'

/** A named limit: at most `max` attempts per visitor every `windowSec` seconds. */
export type RateLimit = { name: string; max: number; windowSec: number }

/**
 * Counts one attempt by `who` (usually the client IP) and says whether it is still within the
 * limit: `true` = allowed. A finished window starts over at 1. Inside a transaction (`tx`) the counter
 * stays locked until it ends, so count last.
 */
export async function hit(
  limit: RateLimit,
  who: string,
  tx: Transaction | typeof db = db,
): Promise<boolean> {
  const key = `${limit.name}:${who}`
  const { rows } = await tx.execute<{ hits: number }>(sql`
    INSERT INTO rate_limits (key, hits, reset_at, updated_at)
    VALUES (${key}, 1, now() + make_interval(secs => ${limit.windowSec}), now())
    ON CONFLICT (key) DO UPDATE SET
      hits = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.hits + 1 END,
      reset_at = CASE
        WHEN rate_limits.reset_at <= now() THEN now() + make_interval(secs => ${limit.windowSec})
        ELSE rate_limits.reset_at
      END,
      updated_at = now()
    RETURNING hits`)
  return Number(rows[0]?.hits ?? 1) <= limit.max
}

/**
 * The visitor's IP from request headers. A reverse proxy sets `X-Real-IP` to the connecting
 * address; without it, the last `X-Forwarded-For` hop is the one our own proxy appended
 * (earlier hops come from the client and can be forged). `'local'` when neither is present.
 */
export function clientIpFrom(headers: Headers): string {
  return (
    headers.get('x-real-ip')?.trim() ||
    headers.get('x-forwarded-for')?.split(',').pop()?.trim() ||
    'local'
  )
}

/** The current request's visitor IP, for server actions and route handlers. */
export async function clientIp(): Promise<string> {
  return clientIpFrom(await headers())
}

/** Deletes counters that expired more than a day ago and returns how many rows went. */
export async function pruneRateLimits(): Promise<number> {
  const result = await db.execute(
    sql`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 day'`,
  )
  return result.rowCount ?? 0
}
