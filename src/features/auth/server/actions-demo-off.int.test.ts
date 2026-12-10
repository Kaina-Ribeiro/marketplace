// Integration tests of the password login with DEMO_MODE=0: a seed account and its right password
// are in the database, and the login is still refused at every entrance.
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { sessions } from '@/db/schema'
import { createDemoAccount, resetAuth } from '@/test/auth'
import { form, redirectOf, requestHeaders } from '@/test/request'
import { logInWithPassword } from './actions'
import { auth } from './auth'

vi.mock('@/lib/env', async (importOriginal) => {
  const { env } = await importOriginal<typeof import('@/lib/env')>()
  return { env: { ...env, demoMode: false } }
})
vi.mock('next/headers', async () => {
  const { requestHeaders } = await import('@/test/request')
  return { headers: async () => requestHeaders.current }
})

const email = 'dona@marketplace.test'
const password = 'a-demo-password'

beforeEach(async () => {
  await resetAuth()
  requestHeaders.current = new Headers()
  await createDemoAccount({ email, name: 'Bel', password })
})

it('refuses the right password in the action', async () => {
  const target = await redirectOf(logInWithPassword(form({ email, senha: password })))
  expect(target).toBe('/entrar?erro=falhou')
  expect(await db.$count(sessions)).toBe(0)
})

it('refuses the right password in the library too', async () => {
  await expect(auth.api.signInEmail({ body: { email, password } })).rejects.toThrow()
  expect(await db.$count(sessions)).toBe(0)
})
