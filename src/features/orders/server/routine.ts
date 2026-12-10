import 'server-only'

// What the orders need without anybody asking: the server starts it when it boots
// (src/instrumentation-node.ts). /api/health says when it stops finishing its runs (src/lib/heartbeat.ts).
import { pruneExpiredLogins } from '@/features/auth/server/prune'
import { ORDER_ROUTINE, routineRan, routineStarted } from '@/lib/heartbeat'
import { pruneRateLimits } from '@/lib/rate-limit'
import { deliverShippedOrders } from './deliver'
import { expireOrders } from './expire'

/** How long after one run the next one starts. */
const EVERY_MS = 60_000

/** A run still going after this long is logged once: something it waits for is stuck. */
export const SLOW_RUN_MS = 5 * 60_000

/** How often the cleaning tasks run (the first run after the boot does them too). */
export const CLEAN_EVERY_MS = 60 * 60_000

/** One job of the routine; `what` names it in the log when it fails. */
export type RoutineTask = { what: string; run: () => Promise<unknown> }

/** The jobs of every run and the hourly ones. */
export type RoutineTasks = { everyRun: RoutineTask[]; everyHour: RoutineTask[] }

const orderTasks: RoutineTasks = {
  everyRun: [
    { what: 'the expiry', run: expireOrders },
    { what: 'the automatic delivery', run: deliverShippedOrders },
  ],
  everyHour: [
    { what: 'the cleaning of the rate limits', run: pruneRateLimits },
    { what: 'the cleaning of the expired logins', run: pruneExpiredLogins },
  ],
}

/**
 * Expires the unpaid orders and delivers the ones nobody confirmed, now and then every minute, one run
 * at a time, for as long as the server lives; once an hour it also deletes what expired. A failing job is
 * logged and the others still run. Returns a function that stops it (tests).
 */
export function startOrderRoutine(tasks: RoutineTasks = orderTasks): () => void {
  let next: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let cleanedAt = -Infinity
  const runAll = async (list: RoutineTask[]) => {
    for (const task of list) {
      await task.run().catch((error) => console.error(`[orders] ${task.what} failed:`, error))
    }
  }
  const run = async () => {
    const startedAt = Date.now()
    const slow = setTimeout(
      () =>
        console.error(`[orders] the routine has been running for ${SLOW_RUN_MS / 60_000} minutes`),
      SLOW_RUN_MS,
    )
    slow.unref?.()
    await runAll(tasks.everyRun)
    if (startedAt - cleanedAt >= CLEAN_EVERY_MS) {
      cleanedAt = startedAt
      await runAll(tasks.everyHour)
    }
    clearTimeout(slow)
    routineRan(ORDER_ROUTINE)
    if (stopped) return
    next = setTimeout(run, EVERY_MS)
    next.unref?.()
  }
  routineStarted(ORDER_ROUTINE)
  void run()
  return () => {
    stopped = true
    clearTimeout(next)
  }
}
