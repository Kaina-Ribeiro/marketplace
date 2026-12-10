// Integration tests of the "Pagar com Pix" form against the real Postgres: what the browser sends is
// checked here, whatever the page's own script did.
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { items, orders, rateLimits, settings } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { demoSettings } from '@/features/demo/domain/demo-data'
import { createCatalogBase, createItem, resetCatalog } from '@/test/catalog'
import { createBuyer } from '@/test/orders'
import { form, redirectOf } from '@/test/request'
import { placeOrder } from './actions'
import { placeOrderLimit } from './limits'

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

let slug: string

beforeEach(async () => {
  await resetCatalog()
  await db.delete(settings)
  await db.delete(rateLimits)
  await db.insert(settings).values({ ...demoSettings, termsVersion: 3 })
  slug = (await createItem(await createCatalogBase(), { stock: 3, priceCents: 1800 })).slug
  current.user = await createBuyer()
  refreshed.mockClear()
})

const fields = (values: Record<string, string> = {}) => ({
  item: slug,
  qtd: '1',
  chave: randomUUID(),
  nick: 'Rafa_OB',
  nick2: 'Rafa_OB',
  nivel: 'on',
  termos: '3',
  ...values,
})
const without = (...names: string[]) =>
  Object.fromEntries(Object.entries(fields()).filter(([name]) => !names.includes(name)))
const send = (values: Record<string, string>) => placeOrder(null, form(values))

it('creates the order and goes to its Pix page', async () => {
  const path = await redirectOf(send(fields({ nick: ' Rafa_OB ', qtd: '2' })))
  const [order] = await db.select().from(orders)
  expect(order).toMatchObject({ nick: 'Rafa_OB', quantity: 2, totalCents: 3600 })
  expect(path).toBe(`/pedido/${order!.number}/pix`)
})

it('ignores a price, a total, a name or a buyer sent by the browser', async () => {
  await redirectOf(
    send(fields({ preco: '1', totalCents: '1', itemPriceCents: '1', itemName: 'x', buyerId: 'x' })),
  )
  expect(await db.select().from(orders)).toMatchObject([
    { totalCents: 1800, itemPriceCents: 1800, itemName: slug, buyerId: current.user!.id },
  ])
})

describe('refuses', () => {
  it.each([
    ['different nicks', { nick2: 'rafa_ob' }, { nickAgain: 'Os dois nicks precisam ser iguais.' }],
    ['no nick', { nick: ' ' }, { nick: 'Digite o nick do personagem.' }],
    [
      'the terms of another version',
      { termos: '2' },
      { terms: 'Aceite os termos de compra para continuar.' },
    ],
  ])('%s', async (_name, values: Record<string, string>, errors) => {
    expect(await send(fields(values))).toEqual({
      errors,
      alert: 'Confira 1 campo antes de pagar.',
    })
    expect(await db.$count(orders)).toBe(0)
  })

  it('the boxes not ticked', async () => {
    expect(await send(without('nivel', 'termos'))).toMatchObject({
      errors: {
        level20: 'Confirme o nível do personagem para continuar.',
        terms: 'Aceite os termos de compra para continuar.',
      },
    })
    expect(await db.$count(orders)).toBe(0)
  })

  it('a form that did not come from the page', async () => {
    for (const values of [
      without('chave'),
      fields({ chave: 'x' }),
      fields({ qtd: '0' }),
      fields({ qtd: '-1' }),
      fields({ qtd: '1.5' }),
      without('item'),
    ]) {
      await expect(send(values)).rejects.toThrow()
    }
    expect(await db.$count(orders)).toBe(0)
    expect(await db.select({ stock: items.stock }).from(items)).toEqual([{ stock: 3 }])
  })

  it('more than the stock, with the words for each case, and shows the stock of now', async () => {
    expect(await send(fields({ qtd: '4' }))).toEqual({
      errors: {},
      alert: 'Não há mais essa quantidade em estoque.',
    })
    await db.update(items).set({ stock: 0 })
    expect(await send(fields())).toEqual({ errors: {}, alert: 'Esse item acabou de esgotar.' })
    expect(refreshed).toHaveBeenCalledTimes(2)
  })

  it('a total below the minimum', async () => {
    await db.update(items).set({ priceCents: 100 })
    const result = await send(fields())
    expect(result.alert).toMatch(/^O pedido mínimo é R\$\s5,00\.$/)
  })

  it('too many orders in a short time', async () => {
    await db.insert(rateLimits).values({
      key: `${placeOrderLimit.name}:${current.user!.id}`,
      hits: placeOrderLimit.max,
      resetAt: new Date(Date.now() + 60_000),
    })
    expect((await send(fields())).alert).toBe(
      'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
    )
    expect(await db.$count(orders)).toBe(0)
  })
})

describe('access', () => {
  it('without a login, goes to the login and back to the same checkout', async () => {
    current.user = null
    const path = await redirectOf(send(fields({ qtd: '2' })))
    expect(path).toBe(`/entrar?${new URLSearchParams({ voltar: `/comprar/${slug}?qtd=2` })}`)
    expect(await db.$count(orders)).toBe(0)
  })

  it('the seller gets the 404 page', async () => {
    current.user = { ...current.user!, role: 'seller' }
    await expect(send(fields())).rejects.toMatchObject({
      digest: expect.stringContaining('404') as string,
    })
    expect(await db.$count(orders)).toBe(0)
  })
})
