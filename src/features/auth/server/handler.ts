import 'server-only'

// The only login address open over HTTP: GET /api/auth/callback/<provider>, where Discord and Google
// send the person back. Better Auth serves many more (sign-up, change user, list sessions, …); this
// site starts and ends logins with server actions (./actions.ts), so all the others answer 404.
import { clientIpFrom, hit } from '@/lib/rate-limit'
import { loginHref } from '../domain/return-path'
import { auth, type Auth } from './auth'
import { callbackLimit } from './limits'

/** The provider in a callback address, or null for any other address. */
function callbackProvider(url: string): string | null {
  return /^\/api\/auth\/callback\/(discord|google)$/.exec(new URL(url).pathname)?.[1] ?? null
}

/** Answers a request to /api/auth/*. `instance` is replaced only by the tests. */
export async function handleAuthRequest(
  request: Request,
  instance: Auth = auth,
): Promise<Response> {
  const provider = callbackProvider(request.url)
  const { socialProviders, baseURL } = instance.options
  const configured = provider !== null && provider in socialProviders
  if (request.method !== 'GET' || !configured) return new Response('Not Found', { status: 404 })

  if (!(await hit(callbackLimit, clientIpFrom(request.headers)))) {
    return Response.redirect(`${baseURL}${loginHref('/', 'limite')}`, 302)
  }
  const response = await instance.handler(request)
  // Discord or Google did not answer: Better Auth logged it; the person gets the login page.
  return response.status >= 500
    ? Response.redirect(`${baseURL}${loginHref('/', 'falhou')}`, 302)
    : response
}
