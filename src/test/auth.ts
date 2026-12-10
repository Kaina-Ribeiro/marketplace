// Test helpers for the login: an auth instance with made-up provider keys, and a full Discord or
// Google login in which only the provider's own servers are faked. Integration tests only.
import { hashPassword } from 'better-auth/crypto'
import { vi } from 'vitest'
import { db } from '@/db/client'
import { accounts, users } from '@/db/schema'
import { createAuth, type AuthConfig } from '@/features/auth/server/auth'
import { handleAuthRequest } from '@/features/auth/server/handler'
import { providerLogin, type Provider } from '@/features/auth/server/provider-login'
import { emptyTables } from './empty-tables'

/** The site address of the test instance. */
export const testSite = 'http://localhost:3000'

const config: AuthConfig = {
  siteUrl: testSite,
  secret: 'a-test-secret-that-is-long-enough-for-better-auth',
  secureCookies: false,
  demoMode: false,
  discord: { clientId: 'discord-id', clientSecret: 'discord-secret' },
  google: { clientId: 'google-id', clientSecret: 'google-secret' },
}

/** An auth instance with both providers configured and no demo login, unless `overrides` say so. */
export const testAuth = (overrides: Partial<AuthConfig> = {}) =>
  createAuth({ ...config, ...overrides })

/** Deletes every user with their logins, the pending logins and the rate limits. */
export async function resetAuth(): Promise<void> {
  await emptyTables('users', 'verifications', 'rate_limits')
}

/** What Discord answers about the person (`/users/@me`). */
export const discordProfile = (overrides: Record<string, unknown> = {}) => ({
  id: '111',
  username: 'ana_dd',
  global_name: 'Ana',
  discriminator: '0',
  avatar: null,
  email: 'ana@example.com',
  verified: true,
  ...overrides,
})

/** What Google's ID token says about the person. */
export const googleProfile = (overrides: Record<string, unknown> = {}) => ({
  sub: 'g-1',
  name: 'Ana Souza',
  picture: 'https://lh3.googleusercontent.com/a/ana',
  email: 'ana@example.com',
  email_verified: true,
  ...overrides,
})

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** Replaces Discord's and Google's servers; any other address fails the test. */
export function fakeProviders(profile: object): void {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = decodeURIComponent(input instanceof Request ? input.url : String(input))
    if (url === 'https://discord.com/api/oauth2/token') {
      return Response.json({
        access_token: 'discord-access',
        refresh_token: 'discord-refresh',
        token_type: 'Bearer',
        expires_in: 604800,
        scope: 'identify email',
      })
    }
    if (url === 'https://discord.com/api/users/@me') return Response.json(profile)
    if (url === 'https://oauth2.googleapis.com/token') {
      return Response.json({
        access_token: 'google-access',
        id_token: `${base64url({ alg: 'RS256', kid: 'k' })}.${base64url(profile)}.signature`,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'openid email profile',
      })
    }
    throw new Error(`Unexpected request in a test: ${url}`)
  })
}

/** Starts a login like the button does: the `state` sent to the provider and the browser's cookie. */
export async function startLogin(provider: Provider, returnPath = '/') {
  const { headers, response } = await testAuth().api.signInSocial({
    body: providerLogin(provider, returnPath, testSite),
    headers: new Headers(),
    returnHeaders: true,
  })
  const url = new URL(response.url!)
  return {
    url,
    state: url.searchParams.get('state')!,
    cookie: headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; '),
  }
}

/** The browser coming back from the provider. */
export function comeBack(provider: Provider, state: string | null, cookie: string) {
  const query = new URLSearchParams({ code: 'one-time-code', ...(state && { state }) })
  return handleAuthRequest(
    new Request(`${testSite}/api/auth/callback/${provider}?${query}`, {
      headers: { cookie, 'user-agent': 'Vitest', 'x-real-ip': '10.0.0.1' },
    }),
    testAuth(),
  )
}

/** A whole login with `profile`; returns the site's answer to the callback. */
export async function logIn(provider: Provider, profile: object, returnPath = '/') {
  fakeProviders(profile)
  const { state, cookie } = await startLogin(provider, returnPath)
  return comeBack(provider, state, cookie)
}

/** A buyer with a password, as the demo seed stores it. */
export async function createDemoAccount(account: {
  email: string
  name: string
  password: string
}) {
  const [user] = await db
    .insert(users)
    .values({ email: account.email, name: account.name })
    .returning()
  await db.insert(accounts).values({
    userId: user!.id,
    providerId: 'credential',
    accountId: user!.id,
    password: await hashPassword(account.password),
  })
}
