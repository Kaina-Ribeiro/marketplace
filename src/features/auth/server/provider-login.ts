import 'server-only'

// The providers a person can log in with, and the request that starts such a login.
import { loginHref, safeReturnPath } from '../domain/return-path'
import type { AuthConfig } from './auth'

/** The login providers, in the order the login page offers them. */
export const providers = ['discord', 'google'] as const

/** A login provider. */
export type Provider = (typeof providers)[number]

/** The providers that have keys on this stage; the login page offers only these. */
export function configuredProviders(config: Pick<AuthConfig, Provider>): Provider[] {
  return providers.filter((provider) => config[provider] !== null)
}

/**
 * Where a login that worked lands. Only the next request knows who the person is, so without a page to go
 * back to it is the login page, which sends each role to its place (landingPath).
 */
export const afterLogin = (returnPath: string): string =>
  returnPath === '/' ? '/entrar' : returnPath

/**
 * The body of Better Auth's `signInSocial`: where the person lands after the login and where after
 * a failure. Both are full addresses of this site built from a checked path.
 */
export function providerLogin(provider: Provider, returnPath: unknown, siteUrl: string) {
  const path = safeReturnPath(returnPath)
  return {
    provider,
    callbackURL: `${siteUrl}${afterLogin(path)}`,
    errorCallbackURL: `${siteUrl}${loginHref(path, 'falhou')}`,
  }
}
