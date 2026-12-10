// Integration tests of "Dados da loja" against the real Postgres: the owner changes the store, the legal texts
// of the same row stay, and nobody else reads or writes it here.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { settings } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import { createShop, statusOf, type Shop } from '@/test/panel'
import { renewsKeptPages } from '@/test/kept-pages'
import { form, redirectOf } from '@/test/request'
import { getStoreSettings } from './edit-settings'
import { submitStore } from './panel-actions'

const { current, refreshed } = vi.hoisted(() => ({
  current: { user: null as User | null },
  refreshed: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ refresh: refreshed }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

let shop: Shop
beforeEach(async () => {
  shop = await createShop()
  current.user = shop.bel
  refreshed.mockClear()
  await db.delete(settings)
})

const fields = (values: Record<string, string> = {}) =>
  form({
    entrega: '45',
    abre: '10',
    fecha: '24',
    minimo: '7,50',
    pix: '20',
    confirma: '5',
    whatsapp: 'wa.me/5521999999999',
    discord: 'https://discord.gg/abc123',
    razao: 'Otávio',
    cnpj: '11222333000181',
    cidade: 'Niterói',
    email: 'oi@marketplace.test',
    ...values,
  })
const stored = {
  deliveryMinutes: 45,
  opensAtHour: 10,
  closesAtHour: 24,
  minOrderCents: 750,
  pixExpiryMinutes: 20,
  autoConfirmDays: 5,
  whatsappUrl: 'https://wa.me/5521999999999',
  discordUrl: 'https://discord.gg/abc123',
  legalName: 'Otávio',
  legalTaxId: '11.222.333/0001-81',
  legalCity: 'Niterói',
  legalEmail: 'oi@marketplace.test',
}

describe('saving', () => {
  it("renews the store's kept pages, whose footer and item pages show these values", async () => {
    expect(await renewsKeptPages(() => submitStore(null, fields()))).toBe(true)
  })

  it('writes the first row of a new store, which still has no terms', async () => {
    expect(await submitStore(null, fields())).toEqual({ saved: true })
    expect(await db.select().from(settings)).toMatchObject([{ ...stored, termsVersion: null }])
    expect(refreshed).toHaveBeenCalledOnce()
  })

  it('changes the values and leaves the legal texts as they are', async () => {
    const texts = { termsText: 'Oi', termsVersion: 7, refundVersion: 2, privacyVersion: 3 }
    await db.insert(settings).values({ ...demoSettings, ...texts })
    await submitStore(null, fields())
    expect(await getStoreSettings(shop.bel)).toMatchObject({ id: 1, ...stored, ...texts })
  })

  it('says what is wrong in each field, and stores nothing', async () => {
    await db.insert(settings).values(demoSettings)
    expect(await submitStore(null, fields({ minimo: '', cnpj: '1' }))).toEqual({
      errors: {
        minOrder: 'Escreva um valor, como 5,00.',
        legalTaxId: 'Esse CNPJ não existe. Confira os números.',
      },
      alert: 'Confira 2 campos antes de salvar.',
    })
    expect(await db.select().from(settings)).toMatchObject([{ legalName: demoSettings.legalName }])
    expect(refreshed).not.toHaveBeenCalled()
    // A field left out, or a file in its place, is an empty one.
    const odd = form({})
    odd.set('entrega', new File(['x'], 'x.txt'))
    expect(await submitStore(null, odd)).toMatchObject({
      alert: 'Confira 6 campos antes de salvar.',
    })
  })
})

it('is for the owner only', async () => {
  for (const [user, status] of [
    [null, 401],
    [shop.lumi, 403],
    [shop.rafa, 403],
  ] as const) {
    expect(await statusOf(getStoreSettings(user))).toBe(status)
    current.user = user
    const answer = submitStore(null, fields())
    if (user) await expect(answer).rejects.toThrow()
    else expect(await redirectOf(answer)).toBe('/entrar?voltar=%2Fpainel')
  }
  expect(await db.$count(settings)).toBe(0)
})
