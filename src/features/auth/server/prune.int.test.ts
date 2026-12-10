// Integration test of the hourly deletion of logins nobody can use (audit 2026-12-09, O06).
import { sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { sessions, verifications } from '@/db/schema'
import { resetAuth } from '@/test/auth'
import { createBuyer } from '@/test/orders'
import { pruneExpiredLogins } from './prune'

beforeEach(() => resetAuth())

describe('pruneExpiredLogins', () => {
  it('deletes the expired sessions and pending logins, and keeps the valid ones', async () => {
    const buyer = await createBuyer()
    const past = sql`now() - interval '1 minute'`
    const future = sql`now() + interval '1 minute'`
    await db.insert(sessions).values([
      { token: 'old', userId: buyer.id, expiresAt: past },
      { token: 'valid', userId: buyer.id, expiresAt: future },
    ])
    await db.insert(verifications).values([
      { identifier: 'old', value: 'x', expiresAt: past },
      { identifier: 'valid', value: 'x', expiresAt: future },
    ])

    expect(await pruneExpiredLogins()).toEqual({ sessions: 1, verifications: 1 })
    const left = await db.select({ token: sessions.token }).from(sessions)
    expect(left).toEqual([{ token: 'valid' }])
    const pending = await db.select({ identifier: verifications.identifier }).from(verifications)
    expect(pending).toEqual([{ identifier: 'valid' }])
  })
})
