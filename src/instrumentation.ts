// Next.js server start hook. The boot checks live in ./instrumentation-node.ts, loaded only in
// the Node.js runtime: they use Node APIs (process.exit, pg) that the Edge bundle cannot hold.
// Pattern from node_modules/next/dist/docs/01-app/02-guides/instrumentation.md.
import type { Instrumentation } from 'next'
import { requestErrorLine } from './lib/request-error'

/** Called by Next.js once when the server starts, before it serves any request. */
export async function register(): Promise<void> {
  // eslint-disable-next-line no-restricted-properties -- set by Next.js itself, not app configuration
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { runBootChecks, startRoutines } = await import('./instrumentation-node')
    await runBootChecks()
    await startRoutines()
  }
}

/**
 * Every error of a page, route or action on the server leaves one line that says where (audit O03).
 * Next.js already prints the stack; this line is what a search of the log finds.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  console.error(requestErrorLine(error, request, context))
}
