// GET /api/account: who the header of a kept page shows (features/shell/components/StoreHeader.tsx), the
// account and the way to the panel of who asks, nulls for a visitor. It reads only the asker's own session,
// so it needs no role; another site cannot read the answer (no CORS).
import { getHeaderState } from '@/features/shell/server/header'

/** `{ account, panel }`, never kept by the browser or a proxy. */
export async function GET(): Promise<Response> {
  return Response.json(await getHeaderState(), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
