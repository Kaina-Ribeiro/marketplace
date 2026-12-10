// Integration tests for the health answer behind /api/health.
import { Pool } from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { checkDatabase, healthReport } from './health'
import {
  LATE_AFTER_MS,
  ORDER_ROUTINE,
  forgetRoutines,
  routineRan,
  routineStarted,
} from './heartbeat'

beforeEach(() => forgetRoutines())

describe('checkDatabase', () => {
  it('reports a reachable database', async () => {
    expect(await checkDatabase()).toBe(true)
  })

  it('reports an unreachable database quickly instead of hanging (Review Focus 1)', async () => {
    const unreachable = new Pool({ connectionString: 'postgres://x:x@127.0.0.1:1/x' })
    const started = Date.now()
    expect(await checkDatabase(unreachable, 2000)).toBe(false)
    expect(Date.now() - started).toBeLessThan(3000)
    await unreachable.end()
  })
})

describe('healthReport', () => {
  it('is ok while the database answers and the routine runs', async () => {
    routineStarted(ORDER_ROUTINE)
    routineRan(ORDER_ROUTINE)
    const { status, body } = await healthReport()
    expect(status).toBe(200)
    expect(body).toMatchObject({ ok: true, db: true, routine: 'ok' })
    expect(Date.now() - Date.parse(body.routineRanAt!)).toBeLessThan(5_000)
  })

  it('says a late routine with a 200, so the container is not restarted for it', async () => {
    routineStarted(ORDER_ROUTINE, Date.now() - LATE_AFTER_MS - 1)
    const { status, body } = await healthReport()
    expect(status).toBe(200)
    expect(body).toEqual({ ok: false, db: true, routine: 'late', routineRanAt: null })
  })

  it('answers 503 when the database does not answer', async () => {
    routineStarted(ORDER_ROUTINE)
    const unreachable = new Pool({ connectionString: 'postgres://x:x@127.0.0.1:1/x' })
    const { status, body } = await healthReport(unreachable)
    expect(status).toBe(503)
    expect(body).toMatchObject({ ok: false, db: false, routine: 'ok' })
    await unreachable.end()
  })
})
