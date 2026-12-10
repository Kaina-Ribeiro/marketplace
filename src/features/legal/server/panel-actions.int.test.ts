// Integration tests of "Textos" against the real Postgres: a new text is a new version with its date, and a
// new version of the terms asks who is buying to accept again.
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { orders, rateLimits, settings } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import { placeOrder } from '@/features/orders/server/actions'
import { createItem } from '@/test/catalog'
import { createShop, statusOf, type Shop } from '@/test/panel'
import { race } from '@/test/race'
import { form, redirectOf } from '@/test/request'
import { submitText } from './panel-actions'
import { publishText } from './publish-text'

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

const opened = new Date('2026-11-01T12:00:00Z')
let shop: Shop
beforeEach(async () => {
  shop = await createShop()
  current.user = shop.bel
  refreshed.mockClear()
  await db.delete(rateLimits)
  await db.delete(settings)
  await db.insert(settings).values({
    ...demoSettings,
    termsText: 'Só por Pix.',
    termsVersion: 4,
    termsUpdatedAt: opened,
    refundText: null,
    refundVersion: null,
    refundUpdatedAt: null,
  })
})

const send = (values: Record<string, string> = {}) =>
  submitText(null, form({ pagina: 'terms', versao: '4', texto: 'Só por Pix, na hora.', ...values }))
const row = async () => (await db.select().from(settings))[0]!

describe('saving a text', () => {
  it('makes a new version with the date of now, and leaves the other texts as they are', async () => {
    const before = await row()
    const answer = await send()
    const after = await row()
    expect(answer).toEqual({
      saved: { version: 5, updatedAt: after.termsUpdatedAt, changed: true },
    })
    expect(after).toEqual({
      ...before,
      termsText: 'Só por Pix, na hora.',
      termsVersion: 5,
      termsUpdatedAt: expect.any(Date),
      updatedAt: expect.any(Date),
    })
    expect(Date.now() - after.termsUpdatedAt!.getTime()).toBeLessThan(60_000)
    expect(refreshed).toHaveBeenCalledOnce()
  })

  it('the first one of a page is version 1', async () => {
    expect(await send({ pagina: 'refund', versao: '' })).toMatchObject({ saved: { version: 1 } })
    expect(await row()).toMatchObject({ refundText: 'Só por Pix, na hora.', termsVersion: 4 })
  })

  it('the same text is the same version, also from a page opened long ago', async () => {
    const before = await row()
    const same = { saved: { version: 4, updatedAt: opened, changed: false } }
    expect(await send({ texto: '\r\nSó por Pix.\r\n' })).toEqual(same)
    expect(await send({ texto: 'Só por Pix.', versao: '2' })).toEqual(same)
    expect(await row()).toEqual(before)
  })

  it('never goes over a version the owner did not see', async () => {
    const changed = {
      error:
        'Esse texto mudou enquanto você escrevia. Copie o seu, atualize a página e publique de novo.',
    }
    expect(await send({ versao: '3' })).toEqual(changed)
    expect(await send({ versao: '' })).toEqual(changed)
    expect(await row()).toMatchObject({ termsText: 'Só por Pix.', termsVersion: 4 })

    const results = await race(
      'settings',
      [1],
      [
        () => publishText(shop.bel, 'terms', { text: 'Um.', seenVersion: 4 }),
        () => publishText(shop.bel, 'terms', { text: 'Dois.', seenVersion: 4 }),
      ],
    )
    expect(results.filter((result) => 'error' in result)).toEqual([changed])
    expect(await row()).toMatchObject({ termsVersion: 5 })
  })

  it('refuses an empty text, and any text before the store has its data', async () => {
    expect(await send({ texto: ' ' })).toEqual({ error: 'Escreva o texto antes de publicar.' })
    await db.delete(settings)
    expect(await send({ versao: '' })).toEqual({ error: 'Salve primeiro os dados da loja.' })
    expect(refreshed).not.toHaveBeenCalled()
  })

  it('refuses what the page never sends', async () => {
    await expect(send({ pagina: 'legalName' })).rejects.toThrow()
    await expect(send({ versao: '-1' })).rejects.toThrow()
    expect(await row()).toMatchObject({ termsVersion: 4 })
  })
})

it('new terms ask who is in the checkout to accept them again', async () => {
  const { slug } = await createItem(shop.base, { stock: 3, priceCents: 1800 })
  const buy = (termos: string) => {
    current.user = shop.rafa
    return placeOrder(
      null,
      form({
        item: slug,
        qtd: '1',
        chave: randomUUID(),
        nick: 'R',
        nick2: 'R',
        nivel: 'on',
        termos,
      }),
    )
  }
  await send()
  expect(await buy('4')).toMatchObject({
    errors: { terms: 'Aceite os termos de compra para continuar.' },
  })
  expect(await db.$count(orders)).toBe(0)
  await redirectOf(buy('5'))
  expect(await db.select().from(orders)).toMatchObject([{ termsVersion: 5 }])
})

it('is for the owner only', async () => {
  const draft = { text: 'Outro.', seenVersion: 4 }
  expect(await statusOf(publishText(null, 'terms', draft))).toBe(401)
  expect(await statusOf(publishText(shop.lumi, 'terms', draft))).toBe(403)
  expect(await statusOf(publishText(shop.rafa, 'terms', draft))).toBe(403)
  current.user = null
  expect(await redirectOf(send())).toBe('/entrar?voltar=%2Fpainel')
  current.user = shop.lumi
  await expect(send()).rejects.toThrow()
  expect(await row()).toMatchObject({ termsVersion: 4 })
})
