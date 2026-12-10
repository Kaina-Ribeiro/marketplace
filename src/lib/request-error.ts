// The log line of a request that failed on the server (src/instrumentation.ts, `onRequestError`; audit
// 2026-12-09, O03). Pure. It leaves out the query string and the headers: they may carry a search, a
// cookie or a token, and the log is read by whoever runs the server.

/** What Next.js tells about the request (node_modules/next/dist/docs, instrumentation). */
export type FailedRequest = { path: string; method: string }

/** Where in the app it failed. */
export type FailedWhere = { routePath: string; routeType: string }

/** One line: method, path without the query, the route and the error's message and digest. */
export function requestErrorLine(
  error: unknown,
  request: FailedRequest,
  where: FailedWhere,
): string {
  const path = request.path.split('?')[0]
  const message = error instanceof Error ? error.message : String(error)
  const digest =
    typeof error === 'object' && error !== null && 'digest' in error
      ? ` (digest ${String(error.digest)})`
      : ''
  return `[request] ${request.method} ${path} failed in ${where.routeType} ${where.routePath}: ${message}${digest}`
}
