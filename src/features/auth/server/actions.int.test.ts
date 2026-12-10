// Integration tests of the login actions in demo mode, against the real Postgres: the seed accounts'
// password login, the start of a Discord login, the logged-in person and the logout.
// `env` has DEMO_MODE=1 and Discord keys; actions-demo-off.int.test.ts covers DEMO_MODE=0.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { accounts, sessions, users, verifications } from '@/db/schema'
import { createDemoAccount, resetAuth } from '@/test/auth'
import { form, redirectOf, requestHeaders } from '@/test/request'
import { logInWithPassword, logInWithProvider, logOut } from './actions'
import { auth } from './auth'
import { getAccountSummary, getCurrentUser } from './session'

vi.mock('@/lib/env', async (importOriginal) => {
  const { env } = await importOriginal<typeof import('@/lib/env')>()
  const discord = { clientId: 'discord-id', clientSecret: 'discord-secret' }
  return { env: { ...env, demoMode: true, auth: { ...env.auth, discord, google: null } } }
})
vi.mock('next/headers', async () => {
  const { requestHeaders } = await import('@/test/request')
  return { headers: async () => requestHeaders.current }
})

const password = 'a-demo-password'
const credentials = { email: 'comprador@marketplace.test', senha: password, voltar: '/itens?q=a' }

beforeEach(async () => {
  await resetAuth()
  requestHeaders.current = new Headers()
  await createDemoAccount({ email: credentials.email, name: 'Rafa_OB', password })
})

/** Makes the next calls come from a browser logged in as the demo buyer. */
async function beLoggedIn() {
  const { headers } = await auth.api.signInEmail({
    body: { email: credentials.email, password },
    headers: new Headers(),
    returnHeaders: true,
  })
  requestHeaders.current = new Headers({ cookie: headers.getSetCookie()[0]!.split(';')[0]! })
}

describe('logInWithPassword in demo mode', () => {
  it('opens a session and goes back to where the person came from', async () => {
    expect(await redirectOf(logInWithPassword(form(credentials)))).toBe('/itens?q=a')
    expect(await db.$count(sessions)).toBe(1)
  })

  it('ignores the case and the spaces around the e-mail', async () => {
    const typed = { ...credentials, email: ' Comprador@Marketplace.test ' }
    expect(await redirectOf(logInWithPassword(form(typed)))).toBe('/itens?q=a')
  })

  it('without a page to go back to, lands where the login page sends each role', async () => {
    const fromHome = { email: credentials.email, senha: password }
    expect(await redirectOf(logInWithPassword(form(fromHome)))).toBe('/entrar')
  })

  it('never leaves the site', async () => {
    const evil = { ...credentials, voltar: '//evil.example' }
    expect(await redirectOf(logInWithPassword(form(evil)))).toBe('/entrar')
  })

  it.each([
    ['a wrong password', { ...credentials, senha: 'another-password' }],
    ['an unknown e-mail', { ...credentials, email: 'ninguem@marketplace.test' }],
    ['something that is not an e-mail', { ...credentials, email: 'x' }],
    ['an empty form', { voltar: '/itens?q=a' }],
  ])('refuses %s with the same answer', async (_name, fields) => {
    expect(await redirectOf(logInWithPassword(form(fields)))).toBe(
      '/entrar?voltar=%2Fitens%3Fq%3Da&erro=senha',
    )
    expect(await db.$count(sessions)).toBe(0)
  })

  it('refuses an account that has no password', async () => {
    await db.update(accounts).set({ password: null })
    expect(await redirectOf(logInWithPassword(form(credentials)))).toContain('erro=senha')
  })

  it('tells a deactivated account so, only with the right password', async () => {
    await db.update(users).set({ deactivatedAt: new Date() })
    expect(await redirectOf(logInWithPassword(form(credentials)))).toBe(
      '/entrar?voltar=%2Fitens%3Fq%3Da&erro=desativada',
    )
    const wrong = { ...credentials, senha: 'another-password' }
    expect(await redirectOf(logInWithPassword(form(wrong)))).toContain('erro=senha')
    expect(await db.$count(sessions)).toBe(0)
  })

  it('stops a visitor after 20 attempts, even with the right password', async () => {
    requestHeaders.current = new Headers({ 'x-real-ip': '10.0.0.7' })
    const wrong = { ...credentials, senha: 'another-password' }
    for (let i = 0; i < 20; i++) await redirectOf(logInWithPassword(form(wrong)))
    expect(await redirectOf(logInWithPassword(form(credentials)))).toContain('erro=limite')
    expect(await db.$count(sessions)).toBe(0)
  })

  it('creates no account and changes no role', async () => {
    const extra = { ...credentials, role: 'owner', name: 'X' }
    await redirectOf(logInWithPassword(form(extra)))
    expect(await db.select({ name: users.name, role: users.role }).from(users)).toEqual([
      { name: 'Rafa_OB', role: 'buyer' },
    ])
    await expect(
      auth.api.signUpEmail({
        body: { email: 'novo@example.com', name: 'Novo', password, role: 'owner' } as never,
      }),
    ).rejects.toThrow()
    expect(await db.$count(users)).toBe(1)
  })
})

describe('logInWithProvider', () => {
  it('sends the person to Discord, with the callback of this site', async () => {
    const target = new URL(
      await redirectOf(logInWithProvider(form({ provider: 'discord', voltar: '/kit/x' }))),
    )
    expect(target.origin).toBe('https://discord.com')
    expect(target.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/auth/callback/discord',
    )
    expect(target.searchParams.get('scope')).toBe('identify email')
    const [pending] = await db.select().from(verifications)
    expect(JSON.parse(pending!.value)).toMatchObject({
      callbackURL: 'http://localhost:3000/kit/x',
      errorURL: 'http://localhost:3000/entrar?voltar=%2Fkit%2Fx&erro=falhou',
    })
  })

  it.each(['google', 'github', '', 'credential'])(
    'refuses "%s", which is not offered here',
    async (provider) => {
      const target = await redirectOf(logInWithProvider(form({ provider, voltar: '/kit/x' })))
      expect(target).toBe('/entrar?voltar=%2Fkit%2Fx&erro=falhou')
      expect(await db.$count(verifications)).toBe(0)
    },
  )

  it('stops a visitor after 30 starts', async () => {
    const start = () => redirectOf(logInWithProvider(form({ provider: 'discord' })))
    for (let i = 0; i < 30; i++) await start()
    expect(await start()).toBe('/entrar?erro=limite')
  })
})

describe('the logged-in person', () => {
  it('is null without a session, or with a cookie nobody signed', async () => {
    expect(await getCurrentUser()).toBeNull()
    expect(await getAccountSummary()).toBeNull()
    requestHeaders.current = new Headers({ cookie: 'better-auth.session_token=made.up' })
    expect(await getCurrentUser()).toBeNull()
  })

  it('has only the fields the code needs, and the role as it is now in the database', async () => {
    await beLoggedIn()
    const { id } = (await db.select().from(users))[0]!
    expect(await getCurrentUser()).toEqual({
      id,
      name: 'Rafa_OB',
      email: 'comprador@marketplace.test',
      role: 'buyer',
    })
    await db.update(users).set({ role: 'seller' })
    expect((await getCurrentUser())?.role).toBe('seller')
  })

  it('is null once the account is deactivated, even with a session left over', async () => {
    await beLoggedIn()
    await db.update(users).set({ deactivatedAt: new Date() })
    expect(await getCurrentUser()).toBeNull()
  })

  it('is summed up for the header', async () => {
    await beLoggedIn()
    expect(await getAccountSummary()).toEqual({
      name: 'Rafa_OB',
      initial: 'R',
      source: 'Conta de teste',
    })
  })

  it('is null once the session is over', async () => {
    await beLoggedIn()
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) })
    expect(await getCurrentUser()).toBeNull()
  })
})

describe('logOut', () => {
  it('deletes the session in the database, so the old cookie is worth nothing', async () => {
    await beLoggedIn()
    const other = (await db.select().from(users))[0]!
    await db.insert(sessions).values({
      token: 'another-browser',
      userId: other.id,
      expiresAt: new Date(Date.now() + 60_000),
    })

    await logOut()

    expect(await getCurrentUser()).toBeNull()
    expect(await db.select({ token: sessions.token }).from(sessions)).toEqual([
      { token: 'another-browser' },
    ])
  })

  it('does nothing without a session', async () => {
    await logOut()
    expect(await db.$count(sessions, eq(sessions.token, 'x'))).toBe(0)
  })
})
