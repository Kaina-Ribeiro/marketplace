// When each routine of the server last finished a run, so /api/health can say that one stopped
// (audit 2026-12-09, O03). Kept on globalThis: Next.js bundles src/instrumentation.ts and the route
// handlers apart, each with its own copy of this module, and they must see the same clock.

/** The routine of the orders (src/features/orders/server/routine.ts), the one /api/health reports. */
export const ORDER_ROUTINE = 'orders'

/** After this long without a finished run, a routine is `late`. */
export const LATE_AFTER_MS = 5 * 60_000

type Beat = { startedAt: number; lastRunAt: number | null }
const store = globalThis as typeof globalThis & { marketplaceHeartbeats?: Map<string, Beat> }
const beats = (store.marketplaceHeartbeats ??= new Map<string, Beat>())

/** The routine `name` begins: it has `LATE_AFTER_MS` to finish its first run. */
export function routineStarted(name: string, now = Date.now()): void {
  beats.set(name, { startedAt: now, lastRunAt: null })
}

/** The routine `name` finished a run. */
export function routineRan(name: string, now = Date.now()): void {
  const beat = beats.get(name)
  if (beat) beat.lastRunAt = now
  else beats.set(name, { startedAt: now, lastRunAt: now })
}

/**
 * `ok`: it finished a run (or began) less than `LATE_AFTER_MS` ago; `late`: longer than that;
 * `off`: it never began in this process. `lastRunAt` is null before the first finished run.
 */
export type RoutineHealth = { state: 'ok' | 'late' | 'off'; lastRunAt: string | null }

/** How the routine `name` is doing. */
export function routineHealth(name: string, now = Date.now()): RoutineHealth {
  const beat = beats.get(name)
  if (!beat) return { state: 'off', lastRunAt: null }
  const lastRunAt = beat.lastRunAt === null ? null : new Date(beat.lastRunAt).toISOString()
  const since = beat.lastRunAt ?? beat.startedAt
  return { state: now - since > LATE_AFTER_MS ? 'late' : 'ok', lastRunAt }
}

/** Forgets every routine. Tests only. */
export function forgetRoutines(): void {
  beats.clear()
}
