'use server'

// The login and logout buttons. Server actions are public endpoints: each one checks its input and
// its limit itself. Next.js accepts them only from this site's own pages (it compares the Origin
// header with the host), and the session cookie is SameSite=Lax.
import 'server-only'

import type { Route } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { env } from '@/lib/env'
import { clientIpFrom, hit } from '@/lib/rate-limit'
import { loginHref, safeReturnPath, type LoginError } from '../domain/return-path'
import { auth } from './auth'
import { passwordLimit, startLoginLimit } from './limits'
import { afterLogin, configuredProviders, providerLogin } from './provider-login'

/** The demo login's fields. 128 is the longest password Better Auth hashes. */
const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  senha: z.string().min(1).max(128),
})

/** "Entrar com Discord" and "Entrar com Google": sends the person to the provider. */
export async function logInWithProvider(form: FormData): Promise<void> {
  const returnPath = safeReturnPath(form.get('voltar'))
  const provider = configuredProviders(env.auth).find((name) => name === form.get('provider'))
  if (!provider) redirect(loginHref(returnPath, 'falhou'))

  const requestHeaders = await headers()
  if (!(await hit(startLoginLimit, clientIpFrom(requestHeaders)))) {
    redirect(loginHref(returnPath, 'limite'))
  }
  const { url } = await auth.api.signInSocial({
    body: providerLogin(provider, returnPath, env.siteUrl),
    headers: requestHeaders,
  })
  // The provider's address, built by Better Auth; typed routes only know this site's pages.
  redirect((url ?? loginHref(returnPath, 'falhou')) as Route)
}

/** The demo login: a seed account's e-mail and password, only with DEMO_MODE=1. */
export async function logInWithPassword(form: FormData): Promise<void> {
  const returnPath = safeReturnPath(form.get('voltar'))
  if (!env.demoMode) redirect(loginHref(returnPath, 'falhou'))

  const requestHeaders = await headers()
  if (!(await hit(passwordLimit, clientIpFrom(requestHeaders)))) {
    redirect(loginHref(returnPath, 'limite'))
  }
  const credentials = credentialsSchema.safeParse(Object.fromEntries(form))
  const refused: LoginError | null = !credentials.success
    ? 'senha'
    : await auth.api
        .signInEmail({
          body: { email: credentials.data.email, password: credentials.data.senha },
          headers: requestHeaders,
        })
        .then(
          () => null,
          (error: { statusCode?: number; body?: { code?: string } }) => {
            if (error.statusCode === 401) return 'senha'
            if (error.body?.code === 'desativada') return 'desativada'
            throw error
          },
        )
  if (refused) redirect(loginHref(returnPath, refused))
  redirect(afterLogin(returnPath) as Route)
}

/** "Sair": deletes the session and the cookie; the person stays on the same page. */
export async function logOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() })
}
