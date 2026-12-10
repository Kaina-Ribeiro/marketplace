// GET /api/auth/callback/discord|google: where Discord and Google send the person back. Everything
// else under /api/auth answers 404 (features/auth/server/handler.ts says why).
import { handleAuthRequest } from '@/features/auth/server/handler'

/** Ends a Discord or Google login. */
export function GET(request: Request): Promise<Response> {
  return handleAuthRequest(request)
}
