// HTTP security headers sent with every response (design D6.4 and D6.5). Pure: next.config.ts
// imports this file, so it has no 'server-only' import and no '@/' alias.

/** One response header, in the shape Next.js `headers()` config expects. */
export type SecurityHeader = { key: string; value: string }

/**
 * Builds the Content Security Policy.
 *
 * Choice (task 1.1, checked in node_modules/next/dist/docs/01-app/02-guides/
 * content-security-policy.md for Next.js 16.4.6): a static policy, the guide's "Without Nonces"
 * setup. A per-request nonce would force every page to render dynamically and break the cached
 * catalog pages (design D7); the hash-based alternative (Subresource Integrity,
 * `experimental.sri`) is still marked experimental, and the design accepts only stable
 * features. So `script-src` keeps `'unsafe-inline'`, which Next.js needs for its inline
 * bootstrap scripts: measured on 2026-12-09 (audit X05), an item page has four of its own (the
 * `TURBOPACK` chunk list and the `self.__next_f` payload, which changes on every request), besides the
 * theme and scroll scripts. A hash for those two would switch `'unsafe-inline'` off and break the four. The store loads no third-party script, so everything else is `'self'`.
 * The login buttons are forms whose answer redirects to Discord or Google, and browsers apply
 * `form-action` to that redirect too, so it names both.
 * In development React needs `eval` (error overlay) and the dev server a WebSocket (`ws:`).
 */
function contentSecurityPolicy(dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://discord.com https://accounts.google.com",
    "frame-ancestors 'none'",
  ].join('; ')
}

/**
 * The security headers for every route. HSTS goes out from every build, whatever the APP_ENV: the
 * Docker image is built once for staging and production, and a browser ignores HSTS that arrives over
 * plain http (RFC 6797, 8.1), which is how the site runs locally. Not in `next dev`, which could be
 * served over https on localhost and would then pin it. Until 2026-12-09 a proxy (src/proxy.ts) added it
 * per request from APP_ENV; with a proxy Next.js keeps up to 10 MB of every request body in memory,
 * even a POST to a page (audit 2026-12-09, X02 and O07), so the proxy is gone.
 */
export function buildSecurityHeaders(opts: { dev: boolean }): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(opts.dev) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ]
  if (!opts.dev) {
    headers.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' })
  }
  return headers
}
