import 'server-only'

// Who is logged in. Every page, action and route asks here, never Better Auth directly.
import { eq } from 'drizzle-orm'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { db } from '@/db/client'
import { accounts } from '@/db/schema'
import { AccessError } from '../domain/access'
import { accountSummary, type AccountSummary, type Role, type User } from '../domain/account'
import { loginHref } from '../domain/return-path'
import { auth } from './auth'

/**
 * The logged-in person, or null. Reads the session and the user from the database once per request,
 * so a logout or a new role counts from the next request on.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const { id, name, email, role, deactivatedAt } = session.user
  // Deactivating deletes the sessions; this is for a login that was already on its way.
  if (deactivatedAt) return null
  // The column is never null; Better Auth types an `input: false` field as optional.
  return { id, name, email, role: role ?? 'buyer' }
})

/**
 * The person, when the role is in the list (see `rolesThat`). Throws AccessError otherwise: 401
 * without a login, 403 with another role. A rule about one record is in ../domain/access.ts.
 */
export function requireRole(user: User | null, roles: readonly Role[]): User {
  if (!user) throw new AccessError(401)
  if (!roles.includes(user.role)) throw new AccessError(403)
  return user
}

/**
 * How a page or a server action answers an AccessError, for a `.catch()`: 401 goes to the login and
 * comes back to `path`; 403 looks like a page that does not exist, so it tells nothing about the
 * record. Any other error goes on.
 */
export function answerAccessError(error: unknown, path: string): never {
  if (!(error instanceof AccessError)) throw error
  if (error.status === 401) redirect(loginHref(path))
  notFound()
}

/**
 * The title of a page only for `roles`, for its `generateMetadata`. Who gets the 404 gets the title of the site's other
 * 404s, so the tab says nothing about the page. It guards nothing: the page still checks.
 */
export async function titleFor(
  roles: readonly Role[],
  title: NonNullable<Metadata['title']>,
): Promise<Metadata> {
  const user = await getCurrentUser()
  return { title: user && !roles.includes(user.role) ? { absolute: 'Baú Estelar' } : title }
}

/** What the header shows of the logged-in person, or null. */
export const getAccountSummary = cache(async (): Promise<AccountSummary | null> => {
  const user = await getCurrentUser()
  if (!user) return null
  const linked = await db
    .select({ provider: accounts.providerId })
    .from(accounts)
    .where(eq(accounts.userId, user.id))
  return accountSummary(
    user.name,
    linked.map((account) => account.provider),
  )
})
