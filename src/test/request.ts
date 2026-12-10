// Test helpers for server actions: the request they run in, a submitted form, and where they
// redirect to. Imports nothing, so a `vi.mock('next/headers')` factory can load it.

/** The request headers a mocked `next/headers` answers with (the browser's cookie and address). */
export const requestHeaders = { current: new Headers() }

/** A submitted form. */
export function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

/** Where a server action redirects to (Next.js redirects by throwing). */
export async function redirectOf(action: Promise<unknown>): Promise<string> {
  try {
    await action
  } catch (error) {
    const digest = (error as { digest?: string }).digest ?? ''
    if (digest.startsWith('NEXT_REDIRECT;')) return digest.split(';').slice(2, -2).join(';')
    throw error
  }
  throw new Error('The action did not redirect.')
}
