import 'server-only'

// Better Auth, the login library: Discord, Google and, in demo mode, the seed
// accounts' password. Sessions live in Postgres; the browser gets one signed httpOnly cookie.
// Only the files of this folder use `auth`: the rest of the code calls ./session.ts and ./actions.ts.
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { betterAuth } from 'better-auth/minimal'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@/db/client'
import { accounts, sessions, users, verifications } from '@/db/schema'
import { env, type ProviderKeys } from '@/lib/env'
import { loginEmail } from '../domain/profile'
import type { LoginError } from '../domain/return-path'

/** What changes between stages, taken from `env` (and replaced by the tests). */
export type AuthConfig = {
  siteUrl: string
  secret: string
  /** Mark the cookies Secure (and name them `__Secure-…`): every stage served over https. */
  secureCookies: boolean
  /** Accept the seed accounts' e-mail and password. */
  demoMode: boolean
  discord: ProviderKeys | null
  google: ProviderKeys | null
}

/** A login lasts 30 days, then the person logs in again. */
const sessionSeconds = 30 * 24 * 60 * 60

/** Shown when a provider sends no name at all; Discord always has one. */
const nameless = 'Comprador'

/** Builds the login for one stage. */
export function createAuth(config: AuthConfig) {
  return betterAuth({
    appName: 'Baú Estelar',
    baseURL: config.siteUrl,
    secret: config.secret,
    database: drizzleAdapter(db, {
      provider: 'pg',
      usePlural: true,
      transaction: true,
      schema: { users, sessions, accounts, verifications },
    }),
    user: {
      additionalFields: {
        // `input: false`: never read from a request or a provider profile. The database default
        // makes a new account a buyer; only the seed (and later the owner's panel) changes it.
        role: { type: ['buyer', 'seller', 'owner'], required: false, input: false },
        deactivatedAt: { type: 'date', required: false, input: false },
      },
    },
    session: {
      expiresIn: sessionSeconds,
      // A page cannot renew the cookie while it renders, so a session is never extended: cookie and
      // row end together. No cookie cache: a deleted session or a changed role counts at once.
      disableSessionRefresh: true,
    },
    account: {
      // Nothing is asked of Discord or Google after the login, so their tokens are never stored:
      // not on the first login (the hook below) and not on the next ones (this option).
      updateAccountOnSignIn: false,
      // The safe values, written out because the plan depends on them (attention point 5): an
      // account is linked by e-mail only when the provider and this database both hold it as
      // verified, and no provider is exempt.
      accountLinking: { enabled: true, trustedProviders: [], requireLocalEmailVerified: true },
    },
    socialProviders: {
      ...(config.discord && {
        discord: {
          ...config.discord,
          mapProfileToUser: (profile) => ({
            name: profile.global_name || profile.username || nameless,
            ...loginEmail('discord', profile.id, profile.email, profile.verified),
          }),
        },
      }),
      ...(config.google && {
        google: {
          ...config.google,
          mapProfileToUser: (profile) => ({
            name: profile.name || nameless,
            ...loginEmail('google', profile.sub, profile.email, profile.email_verified),
          }),
        },
      }),
    },
    // The demo login of the seed accounts. Off, every password login is refused; on, there is still
    // no sign-up by password.
    emailAndPassword: { enabled: config.demoMode, disableSignUp: true },
    databaseHooks: {
      account: {
        create: {
          before: async (account) => ({
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          }),
        },
      },
      session: {
        create: {
          before: async (session, endpoint) => {
            // Every login ends here, whatever the provider. Read through Better Auth, which may be inside a
            // transaction of its own. The code goes to the login page.
            const user = await endpoint?.context.internalAdapter.findUserById(session.userId)
            if (user && 'deactivatedAt' in user && user.deactivatedAt) {
              const code: LoginError = 'desativada'
              throw new APIError('FORBIDDEN', { code, message: 'This account was deactivated.' })
            }
            // The product spec lists what the store keeps of a person; IP address and browser are not in it.
            return { data: { ...session, ipAddress: null, userAgent: null } }
          },
        },
      },
    },
    advanced: {
      useSecureCookies: config.secureCookies,
      database: { generateId: () => crypto.randomUUID() },
      ipAddress: { disableIpTracking: true },
    },
    // The site has its own limiter in Postgres, which holds across copies (./limits.ts).
    rateLimit: { enabled: false },
    // Where a refused callback ends when its `state` is unknown.
    onAPIError: { errorURL: `${config.siteUrl}/entrar` },
    telemetry: { enabled: false },
    // Must stay last: writes the cookies of a login made inside a server action.
    plugins: [nextCookies()],
  })
}

/** A login instance (see `createAuth`). */
export type Auth = ReturnType<typeof createAuth>

/** The login of this stage. */
export const auth: Auth = createAuth({
  siteUrl: env.siteUrl,
  secret: env.auth.secret,
  secureCookies: env.appEnv !== 'local',
  // env.ts already refuses DEMO_MODE=1 in production; repeated here because it opens a login.
  demoMode: env.demoMode && env.appEnv !== 'production',
  discord: env.auth.discord,
  google: env.auth.google,
})
