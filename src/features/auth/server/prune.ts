import 'server-only'

// Deletes the logins nobody can use any more (audit 2026-12-09, O06): Better Auth refuses an expired
// session or verification, but leaves its row. Called once an hour by the routine of the orders.
import { lt, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { sessions, verifications } from '@/db/schema'

/** Deletes the expired sessions and pending logins; returns how many rows of each went. */
export async function pruneExpiredLogins(): Promise<{ sessions: number; verifications: number }> {
  const gone = await Promise.all([
    db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`)),
    db.delete(verifications).where(lt(verifications.expiresAt, sql`now()`)),
  ])
  return { sessions: gone[0].rowCount ?? 0, verifications: gone[1].rowCount ?? 0 }
}
