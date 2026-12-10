// Integration tests of the server actions of the panel's items, against the real Postgres: what the browser
// sends is checked here, and who may not use the panel writes nothing.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { items } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { createItem } from '@/test/catalog'
import { createShop, type Shop } from '@/test/panel'
import { form, redirectOf } from '@/test/request'
import { submitItem, submitKit, updatePrice, updateShown, updateStock } from './panel-actions'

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
  current.user = shop.lumi
  refreshed.mockClear()
})

const fields = (values: Record<string, string> = {}) => ({
  id: '',
  nome: 'Bênção Celeste',
  categoria: 'perolas',
  qualidade: 'excellent',
  nivel: '',
  preco: '9,90',
  estoque: '2',
  estoqueVisto: '0',
  unidade: 'unidade',
  foto: '',
  vendedor: '',
  naLoja: 'on',
  ...values,
})
const sendItem = (data: FormData) => submitItem(null, data)
const row = async () => (await db.select().from(items).where(eq(items.name, 'Bênção Celeste')))[0]!

describe('the item form', () => {
  it('adds the item, with its attributes in order', async () => {
    const data = form(fields())
    for (const [label, value] of [
      ['Tipo', 'Evolução'],
      ['', ''],
      ['Efeito', 'asas'],
    ] as const) {
      data.append('atributo', label)
      data.append('valor', value)
    }
    const answer = await sendItem(data)
    expect(await row()).toMatchObject({
      priceCents: 990,
      stock: 2,
      active: true,
      attributes: [
        { label: 'Tipo', value: 'Evolução' },
        { label: 'Efeito', value: 'asas' },
      ],
    })
    expect(answer).toEqual({ saved: { id: (await row()).id, slug: 'bencao-celeste' } })
    expect(refreshed).toHaveBeenCalledOnce()
  })

  it('edits it: without the box it is hidden, and the stock counts from what the page showed', async () => {
    const { id } = await createItem(shop.base, { stock: 1 })
    const hidden = form(fields({ id: String(id), estoque: '5', estoqueVisto: '3' }))
    hidden.delete('naLoja')
    expect(await sendItem(hidden)).toMatchObject({ saved: { id } })
    expect(await row()).toMatchObject({ id, stock: 3, active: false })
  })

  it('says what is wrong, in each field and over the button', async () => {
    expect(await sendItem(form(fields({ nome: '', preco: '' })))).toEqual({
      errors: { name: 'Escreva o nome do item.', price: 'Escreva um preço, como 6,00.' },
      alert: 'Confira 2 campos antes de salvar.',
    })
    // A field left out is an empty one.
    expect(await sendItem(form({ id: '', estoqueVisto: '0' }))).toMatchObject({
      alert: 'Confira 5 campos antes de salvar.',
    })
    expect(refreshed).not.toHaveBeenCalled()
  })

  it('refuses a form that did not come from the page', async () => {
    const { id } = await createItem(shop.base)
    const wrongs: Record<string, string>[] = [
      { id: 'x' },
      { id: '-1' },
      { id: `${id}`, estoqueVisto: '' },
    ]
    for (const wrong of wrongs) {
      await expect(sendItem(form(fields(wrong)))).rejects.toThrow()
    }
    expect(await row()).toBeUndefined()
  })
})

describe('the kit form', () => {
  it('adds the kit, and says what is wrong with the pieces', async () => {
    const [hat, outfit] = [await createItem(shop.base), await createItem(shop.base)]
    const kit = { id: '', nome: 'Kit', qualidade: 'epic', preco: '15', foto: '', naLoja: 'on' }
    expect(await submitKit(null, form({ ...kit, chapeu: String(hat.id) }))).toEqual({
      errors: { pieces: 'Escolha pelo menos 2 peças.' },
      alert: 'Confira 1 campo antes de salvar.',
    })
    const pieces = { roupa: String(outfit.id), chapeu: String(hat.id), arma: '' }
    expect(await submitKit(null, form({ ...kit, ...pieces }))).toEqual({
      saved: { id: expect.any(Number), slug: 'kit' },
    })
    expect(refreshed).toHaveBeenCalledOnce()
  })
})

describe('the fields of the list', () => {
  it('change alone and answer what was and what is', async () => {
    const { id } = await createItem(shop.base, { priceCents: 600, stock: 3 })
    expect(await updatePrice(id, 'R$ 9,90')).toEqual({ before: 600, after: 990 })
    expect(await updateStock(id, 3, '10')).toEqual({ before: 3, after: 10 })
    expect(await updateShown(id, false)).toEqual({ before: true, after: false })
    expect(refreshed).toHaveBeenCalledTimes(3)
  })

  it('say what is wrong and change nothing', async () => {
    const { id } = await createItem(shop.base, { priceCents: 600, stock: 3 })
    expect(await updatePrice(id, 'seis')).toEqual({ error: 'Escreva um preço, como 6,00.' })
    expect(await updateStock(id, 3, '-1')).toEqual({
      error: 'Escreva quantas unidades você tem, como 10.',
    })
    await expect(updateStock(id, -1, '3')).rejects.toThrow()
    await expect(updatePrice('1 OR 1=1' as never, '1')).rejects.toThrow()
    await expect(updateShown(id, 'sim' as never)).rejects.toThrow()
    const [item] = await db.select().from(items)
    expect(item).toMatchObject({ priceCents: 600, stock: 3, active: true })
  })
})

it('a visitor goes to the login; a buyer and another seller get the page that does not exist', async () => {
  const { id } = await createItem(shop.base, { priceCents: 600 })
  const actions = [
    () => sendItem(form(fields({ id: String(id) }))),
    () => updatePrice(id, '1'),
    () => updateStock(id, 5, '1'),
    () => updateShown(id, false),
  ]
  for (const action of actions) {
    current.user = null
    expect(await redirectOf(action())).toBe('/entrar?voltar=%2Fpainel')
    for (const user of [shop.rafa, shop.lia]) {
      current.user = user
      await expect(action()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
    }
  }
  const [item] = await db.select().from(items)
  expect(item).toMatchObject({ priceCents: 600, stock: 5, active: true })
})
