// Integration tests of the server actions of "Pessoas", against the real Postgres.
import { eq } from 'drizzle-orm'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { users } from '@/db/schema'
import { createShop, type Shop } from '@/test/panel'
import { redirectOf } from '@/test/request'
import type { Role, User } from '../domain/account'
import { updateDeactivated, updateRole } from './people-actions'

const { current, refreshed } = vi.hoisted(() => ({
  current: { user: null as User | null },
  refreshed: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ refresh: refreshed }))
vi.mock('./session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./session')>()),
  getCurrentUser: async () => current.user,
}))

let shop: Shop
beforeEach(async () => {
  shop = await createShop()
  current.user = shop.bel
  refreshed.mockClear()
})
const rafa = async () =>
  (
    await db
      .select({ role: users.role, deactivatedAt: users.deactivatedAt })
      .from(users)
      .where(eq(users.id, shop.rafa.id))
  )[0]

it('gives a role and deactivates, with what undoes it', async () => {
  expect(await updateRole(shop.rafa.id, 'seller')).toEqual({ before: 'buyer', after: 'seller' })
  expect(await updateDeactivated(shop.rafa.id, true)).toEqual({ before: false, after: true })
  expect(await rafa()).toEqual({ role: 'seller', deactivatedAt: expect.any(Date) })
  expect(refreshed).toHaveBeenCalledTimes(2)
})

it('says why the own account stays as it is', async () => {
  const own = { error: 'Você não pode mudar a sua própria conta. Peça para outra dona.' }
  expect(await updateRole(shop.bel.id, 'buyer')).toEqual(own)
  expect(await updateDeactivated(shop.bel.id, true)).toEqual(own)
  expect(refreshed).not.toHaveBeenCalled()
})

it('refuses what the page never sends, and whoever is not an owner', async () => {
  await expect(updateRole(shop.rafa.id, 'admin' as Role)).rejects.toThrow()
  await expect(updateRole({} as string, 'owner')).rejects.toThrow()
  await expect(updateDeactivated(shop.rafa.id, 'yes' as unknown as boolean)).rejects.toThrow()
  for (const user of [shop.lumi, shop.rafa]) {
    current.user = user
    await expect(updateRole(shop.rafa.id, 'owner')).rejects.toThrow()
    await expect(updateDeactivated(shop.rafa.id, true)).rejects.toThrow()
  }
  current.user = null
  expect(await redirectOf(updateRole(shop.rafa.id, 'owner'))).toBe('/entrar?voltar=%2Fpainel')
  expect(await redirectOf(updateDeactivated(shop.rafa.id, true))).toBe('/entrar?voltar=%2Fpainel')
  expect(await rafa()).toEqual({ role: 'buyer', deactivatedAt: null })
})
