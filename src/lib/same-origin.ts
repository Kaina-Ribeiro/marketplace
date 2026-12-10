// Whether a request was made by a page of this site. A route handler that writes checks this first:
// Next.js does it for server actions, not for routes. The session cookie is SameSite=Lax, which already
// keeps it out of another site's POST; this is the second lock, and it also refuses a sibling subdomain,
// which counts as the same site.

/**
 * Browsers say where a request comes from in `Sec-Fetch-Site`, which no page can forge. One that does
 * not send it (an old one, or plain http on the local network) still sends `Origin` with a POST.
 */
export function isSameOrigin(request: Request): boolean {
  const { headers } = request
  const site = headers.get('sec-fetch-site')
  if (site) return site === 'same-origin'
  const origin = headers.get('origin')
  const host = headers.get('x-forwarded-host') ?? headers.get('host')
  return host !== null && origin !== null && URL.canParse(origin) && new URL(origin).host === host
}
