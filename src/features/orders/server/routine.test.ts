// Unit tests of the routine's rhythm (audit 2026-12-09, O01, O03, O06), with a fake clock and jobs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ORDER_ROUTINE, forgetRoutines, routineHealth } from '@/lib/heartbeat'
import { CLEAN_EVERY_MS, SLOW_RUN_MS, startOrderRoutine } from './routine'

let stop = () => {}

beforeEach(() => {
  vi.useFakeTimers()
  forgetRoutines()
})

afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const job = (what: string, run: () => Promise<unknown> = async () => {}) => ({
  what,
  run: vi.fn(run),
})

describe('startOrderRoutine', () => {
  it('runs every minute and cleans once an hour, starting at the boot', async () => {
    const expire = job('expiry')
    const clean = job('clean')
    stop = startOrderRoutine({ everyRun: [expire], everyHour: [clean] })
    await vi.advanceTimersByTimeAsync(0)
    expect(expire.run).toHaveBeenCalledTimes(1)
    expect(clean.run).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(CLEAN_EVERY_MS - 1)
    expect(expire.run).toHaveBeenCalledTimes(60)
    expect(clean.run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(clean.run).toHaveBeenCalledTimes(2)
  })

  it('keeps going when a job fails, and tells the health it ran', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = job('the expiry', () => Promise.reject(new Error('boom')))
    const deliver = job('the delivery')
    stop = startOrderRoutine({ everyRun: [broken, deliver], everyHour: [] })
    await vi.advanceTimersByTimeAsync(0)
    expect(deliver.run).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledWith('[orders] the expiry failed:', expect.any(Error))
    expect(routineHealth(ORDER_ROUTINE).state).toBe('ok')
    expect(routineHealth(ORDER_ROUTINE).lastRunAt).not.toBeNull()
  })

  it('logs a run that is stuck, and the health calls it late after five minutes', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stuck = job('stuck', () => new Promise(() => {}))
    stop = startOrderRoutine({ everyRun: [stuck], everyHour: [] })
    await vi.advanceTimersByTimeAsync(SLOW_RUN_MS - 1)
    expect(error).not.toHaveBeenCalled()
    expect(routineHealth(ORDER_ROUTINE).state).toBe('ok')
    await vi.advanceTimersByTimeAsync(2)
    expect(error).toHaveBeenCalledWith('[orders] the routine has been running for 5 minutes')
    expect(routineHealth(ORDER_ROUTINE)).toEqual({ state: 'late', lastRunAt: null })
  })
})
