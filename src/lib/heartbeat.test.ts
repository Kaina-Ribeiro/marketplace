// Unit tests of the routines' clock behind /api/health (audit 2026-12-09, O03).
import { beforeEach, describe, expect, it } from 'vitest'
import {
  LATE_AFTER_MS,
  forgetRoutines,
  routineHealth,
  routineRan,
  routineStarted,
} from './heartbeat'

beforeEach(() => forgetRoutines())

describe('routineHealth', () => {
  it('is off for a routine that never began', () => {
    expect(routineHealth('orders')).toEqual({ state: 'off', lastRunAt: null })
  })

  it('gives a routine that began five minutes to finish its first run', () => {
    routineStarted('orders', 0)
    expect(routineHealth('orders', LATE_AFTER_MS)).toEqual({ state: 'ok', lastRunAt: null })
    expect(routineHealth('orders', LATE_AFTER_MS + 1).state).toBe('late')
  })

  it('counts the five minutes from the last finished run', () => {
    routineStarted('orders', 0)
    routineRan('orders', 60_000)
    expect(routineHealth('orders', 60_000 + LATE_AFTER_MS)).toEqual({
      state: 'ok',
      lastRunAt: new Date(60_000).toISOString(),
    })
    expect(routineHealth('orders', 60_001 + LATE_AFTER_MS).state).toBe('late')
  })
})
