// GET /api/health: liveness, database and routine check for the Docker HEALTHCHECK, the host's
// deploy check and uptime monitors. Public on purpose; it reveals only up/down and a time.
import { healthReport } from '@/lib/health'

/** Always run on request: a cached health answer would hide an outage. */
export const dynamic = 'force-dynamic'

/** 200 while Postgres answers, 503 when not; the body says the rest (src/lib/health.ts). */
export async function GET(): Promise<Response> {
  const { status, body } = await healthReport()
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}
