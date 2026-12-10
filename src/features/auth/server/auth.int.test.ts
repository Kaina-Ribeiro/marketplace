// Integration tests of the Discord and Google login against the real Postgres: which accounts are
// linked, what is stored, and which callbacks are refused. Only Discord's and Google's own servers
// are faked (src/test/auth.ts).
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { accounts, sessions, users, verifications } from '@/db/schema'
import {
  comeBack,
  discordProfile,
  fakeProviders,
  googleProfile,
  logIn,
  resetAuth,
  startLogin,
  testAuth,
  testSite,
} from '@/test/auth'
import { loginErrorOf } from '../domain/return-path'
import { handleAuthRequest } from './handler'

beforeEach(resetAuth)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/** Every user with the login providers linked to it. */
async function usersWithProviders() {
  const rows = await db
    .select({ email: users.email, role: users.role, provider: accounts.providerId })
    .from(users)
    .leftJoin(accounts, eq(accounts.userId, users.id))
    .orderBy(users.email, accounts.providerId)
  return rows
}

describe('first login', () => {
  it('creates a buyer and a session, and goes back to the page the person came from', async () => {
    const response = await logIn('discord', discordProfile(), '/item/perola?x=1')

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(`${testSite}/item/perola?x=1`)
    expect(await db.select().from(users)).toMatchObject([
      { name: 'Ana', email: 'ana@example.com', emailVerified: true, role: 'buyer' },
    ])
    expect(await db.$count(sessions)).toBe(1)
    const cookie = response.headers.getSetCookie().find((value) => value.includes('session_token'))
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
  })

  it('keeps no provider token, IP address or browser name', async () => {
    await logIn('google', googleProfile())
    expect(await db.select().from(accounts)).toMatchObject([
      {
        providerId: 'google',
        accountId: 'g-1',
        accessToken: null,
        refreshToken: null,
        idToken: null,
      },
    ])
    expect(await db.select().from(sessions)).toMatchObject([{ ipAddress: null, userAgent: null }])
  })

  it('logs the same person in again without a second account', async () => {
    await logIn('discord', discordProfile())
    await logIn('discord', discordProfile())
    expect(await db.$count(users)).toBe(1)
    expect(await db.$count(accounts)).toBe(1)
    expect(await db.$count(sessions)).toBe(2)
    const [account] = await db.select().from(accounts)
    expect(account).toMatchObject({ accessToken: null, refreshToken: null, idToken: null })
  })
})

describe('a deactivated account', () => {
  it('gets no session, and the login page says why', async () => {
    await logIn('discord', discordProfile())
    await db.delete(sessions)
    await db.update(users).set({ deactivatedAt: new Date() })
    const response = await logIn('discord', discordProfile(), '/itens')
    const address = new URL(response.headers.get('location')!)
    expect(address.pathname).toBe('/entrar')
    expect(loginErrorOf(Object.fromEntries(address.searchParams))).toBe('desativada')
    expect(response.headers.getSetCookie().join()).not.toMatch(/session_token=[^;]/)
    expect(await db.$count(sessions)).toBe(0)
  })

  it('logs in again after it is reactivated', async () => {
    await logIn('discord', discordProfile())
    await db.update(users).set({ deactivatedAt: new Date() })
    await db.update(users).set({ deactivatedAt: null })
    const response = await logIn('discord', discordProfile(), '/itens')
    expect(response.headers.get('location')).toBe(`${testSite}/itens`)
    expect(await db.$count(sessions)).toBe(2)
  })
})

describe('linking accounts by e-mail (plan, attention point 5)', () => {
  it('links Discord and Google when both say the e-mail is verified', async () => {
    await logIn('discord', discordProfile())
    await logIn('google', googleProfile({ email: 'ANA@example.com' }))
    expect(await usersWithProviders()).toEqual([
      { email: 'ana@example.com', role: 'buyer', provider: 'discord' },
      { email: 'ana@example.com', role: 'buyer', provider: 'google' },
    ])
  })

  it('never enters an existing account through an unverified Discord e-mail', async () => {
    await logIn('google', googleProfile())
    const response = await logIn('discord', discordProfile({ verified: false }))

    expect(response.headers.get('location')).toBe(`${testSite}/entrar`)
    expect(await usersWithProviders()).toEqual([
      { email: 'ana@example.com', role: 'buyer', provider: 'google' },
      { email: 'discord-111@sem-email.invalid', role: 'buyer', provider: 'discord' },
    ])
  })

  it('does not let an unverified Discord e-mail block or capture its real owner', async () => {
    await logIn('discord', discordProfile({ verified: false }))
    await logIn('google', googleProfile())
    expect(await usersWithProviders()).toEqual([
      { email: 'ana@example.com', role: 'buyer', provider: 'google' },
      { email: 'discord-111@sem-email.invalid', role: 'buyer', provider: 'discord' },
    ])
  })

  it('accepts a Discord account without any e-mail (made with a phone)', async () => {
    await logIn('discord', discordProfile({ email: null, verified: false }))
    expect(await usersWithProviders()).toEqual([
      { email: 'discord-111@sem-email.invalid', role: 'buyer', provider: 'discord' },
    ])
  })

  it('refuses to link when the e-mail stored here was never verified', async () => {
    await db.insert(users).values({ name: 'Bel', email: 'ana@example.com', role: 'owner' })
    const response = await logIn('google', googleProfile(), '/itens')

    const location = new URL(response.headers.get('location')!)
    expect(location.pathname).toBe('/entrar')
    expect(location.searchParams.get('voltar')).toBe('/itens')
    expect(location.searchParams.get('erro')).toBe('falhou')
    expect(await db.$count(accounts)).toBe(0)
    expect(await db.$count(sessions)).toBe(0)
  })
})

describe('the role', () => {
  it('is ignored when a provider profile carries one', async () => {
    await logIn('discord', { ...discordProfile(), role: 'owner' })
    await logIn('google', { ...googleProfile({ email: 'b@example.com' }), role: 'owner' })
    expect((await usersWithProviders()).map((row) => row.role)).toEqual(['buyer', 'buyer'])
  })

  it('cannot be changed by the logged-in person', async () => {
    const response = await logIn('discord', discordProfile())
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')

    const overHttp = await handleAuthRequest(
      new Request(`${testSite}/api/auth/update-user`, {
        method: 'POST',
        headers: { cookie, origin: testSite, 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'owner' }),
      }),
      testAuth(),
    )
    expect(overHttp.status).toBe(404)
    await expect(
      testAuth().api.updateUser({
        body: { role: 'owner' } as never,
        headers: new Headers({ cookie }),
      }),
    ).rejects.toThrow()
    expect((await usersWithProviders())[0]!.role).toBe('buyer')
  })
})

describe('the callback', () => {
  /** No user and no session came out of `response`, which leads to the login page. */
  async function expectRefused(response: Response) {
    expect(response.status).toBe(302)
    expect(new URL(response.headers.get('location')!).pathname).toBe('/entrar')
    expect(response.headers.getSetCookie().join()).not.toContain('session_token')
    expect(await db.$count(sessions)).toBe(0)
    expect(await db.$count(users)).toBe(0)
  }

  it('refuses a state this site never created', async () => {
    fakeProviders(discordProfile())
    const { cookie } = await startLogin('discord')
    await expectRefused(await comeBack('discord', 'made-up-state', cookie))
  })

  it('refuses a missing state', async () => {
    fakeProviders(discordProfile())
    const { cookie } = await startLogin('discord')
    await expectRefused(await comeBack('discord', null, cookie))
  })

  it('refuses a login that another browser started (login CSRF)', async () => {
    fakeProviders(discordProfile())
    const attacker = await startLogin('discord')
    const victim = await startLogin('discord')
    await expectRefused(await comeBack('discord', attacker.state, ''))
    await expectRefused(await comeBack('discord', attacker.state, victim.cookie))
  })

  it('accepts a state only once', async () => {
    fakeProviders(discordProfile())
    const { state, cookie } = await startLogin('discord')
    await comeBack('discord', state, cookie)
    expect(await db.$count(sessions)).toBe(1)
    const again = await comeBack('discord', state, cookie)
    expect(new URL(again.headers.get('location')!).pathname).toBe('/entrar')
    expect(await db.$count(sessions)).toBe(1)
    expect(await db.$count(verifications)).toBe(0)
  })

  it('refuses an old state', async () => {
    fakeProviders(discordProfile())
    const { state, cookie } = await startLogin('discord')
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60 * 1000 })
    await expectRefused(await comeBack('discord', state, cookie))
  })
})

describe('when the provider fails', () => {
  it('goes to the login page instead of showing a bare error', async () => {
    fakeProviders(discordProfile())
    const { state, cookie } = await startLogin('discord')
    const answers = fetch
    vi.stubGlobal('fetch', async (url: URL) => {
      if (String(url).includes('/users/')) throw new TypeError('fetch failed')
      return answers(url)
    })
    const response = await comeBack('discord', state, cookie)
    expect(response.status).toBe(302)
    expect(new URL(response.headers.get('location')!).pathname).toBe('/entrar')
    expect(await db.$count(sessions)).toBe(0)
  })

  it('goes to the login page when the person cancels there', async () => {
    const { state, cookie } = await startLogin('discord', '/itens')
    const response = await handleAuthRequest(
      new Request(`${testSite}/api/auth/callback/discord?error=access_denied&state=${state}`, {
        headers: { cookie },
      }),
      testAuth(),
    )
    const location = new URL(response.headers.get('location')!)
    expect(location.pathname).toBe('/entrar')
    expect(location.searchParams.get('voltar')).toBe('/itens')
  })
})

describe('what is open over HTTP', () => {
  it.each([
    ['POST', 'sign-up/email'],
    ['POST', 'sign-in/email'],
    ['POST', 'sign-in/social'],
    ['POST', 'sign-out'],
    ['POST', 'update-user'],
    ['POST', 'link-social'],
    ['GET', 'get-session'],
    ['GET', 'list-accounts'],
    ['GET', 'callback/github'],
    ['GET', 'callback/discord/'],
    ['GET', 'callback/discord/..%2f..%2fget-session'],
    ['POST', 'callback/discord'],
    ['GET', 'ok'],
  ])('answers 404 to %s /api/auth/%s, even in demo mode', async (method, path) => {
    const response = await handleAuthRequest(
      new Request(`${testSite}/api/auth/${path}`, { method, headers: { origin: testSite } }),
      testAuth({ demoMode: true }),
    )
    expect(response.status).toBe(404)
  })

  it('answers 404 to the callback of a provider without keys', async () => {
    const response = await handleAuthRequest(
      new Request(`${testSite}/api/auth/callback/google?code=c&state=s`),
      testAuth({ google: null }),
    )
    expect(response.status).toBe(404)
  })

  it('limits how often one visitor can call the callback', async () => {
    const call = () =>
      handleAuthRequest(
        new Request(`${testSite}/api/auth/callback/discord?code=c&state=s`, {
          headers: { 'x-real-ip': '10.0.0.9' },
        }),
        testAuth(),
      )
    const responses = []
    for (let i = 0; i < 61; i++) responses.push(await call())
    expect(responses.at(59)!.headers.get('location')).not.toContain('limite')
    expect(responses.at(60)!.headers.get('location')).toBe(`${testSite}/entrar?erro=limite`)
  })
})
