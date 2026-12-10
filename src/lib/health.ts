import 'server-only'

// What /api/health answers (and so the Docker HEALTHCHECK, the host's deploy check and an uptime
// monitor): whether Postgres answers and whether the routine of the orders still finishes its runs.
import type { Pool } from 'pg'
import { pool } from '@/db/client'
import { ORDER_ROUTINE, routineHealth, type RoutineHealth } from './heartbeat'

/**
 * Says whether Postgres answers `SELECT 1` within `timeoutMs`. Never throws and never hangs:
 * any error or a timeout means `false`, so the health route can answer 503 in about two
 * seconds even when the database is down.
 */
export async function checkDatabase(target: Pool = pool, timeoutMs = 2000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs)
  })
  const probe = target.query('SELECT 1').then(
    () => true,
    () => false,
  )
  try {
    return await Promise.race([probe, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** The body of /api/health. `ok` is everything at once: what an uptime monitor looks for. */
export type HealthReport = {
  ok: boolean
  db: boolean
  routine: RoutineHealth['state']
  routineRanAt: string | null
}

/**
 * The health answer. The status is 503 only when the database does not answer: the container's
 * HEALTHCHECK restarts on it. A late routine says so in the body (`ok: false`, `routine: 'late'`) with a
 * 200, because a restart would not fix what holds it (a stuck query, a slow database) and could repeat
 * every few minutes.
 */
export async function healthReport(
  target: Pool = pool,
): Promise<{ status: 200 | 503; body: HealthReport }> {
  const db = await checkDatabase(target)
  const routine = routineHealth(ORDER_ROUTINE)
  return {
    status: db ? 200 : 503,
    body: {
      ok: db && routine.state === 'ok',
      db,
      routine: routine.state,
      routineRanAt: routine.lastRunAt,
    },
  }
}
