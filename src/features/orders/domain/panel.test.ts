// Unit tests of what the panel writes about an order: the stamp of the letter, the two lines at the end of a
// row, and the addresses of its lists.
import { describe, expect, it } from 'vitest'
import {
  amountText,
  buyerSaid,
  panelHref,
  panelQueryOf,
  rowWhen,
  spanText,
  stampOf,
  unitsOnly,
} from './panel'

// São Paulo is three hours behind UTC.
const now = '2026-12-03T17:10:00.000Z' // 14:10
const paid = {
  status: 'paid' as const,
  paidAt: '2026-12-03T16:58:00.000Z', // 13:58
  shippedAt: null,
  sendBy: '2026-12-03T17:28:00.000Z', // 14:28
  late: false,
}
const shipped = { ...paid, status: 'shipped' as const, sendBy: null }

describe('spanText', () => {
  it.each([
    [0, '0 min'],
    [18, '18 min'],
    [60, '1 h'],
    [135, '2 h 15'],
    [1439, '23 h 59'],
    [1440, '1 dia'],
    [4400, '3 dias'],
  ])('%i minutes', (minutes, text) => {
    expect(spanText(minutes)).toBe(text)
  })
})

describe('stampOf', () => {
  it('says until when to send, what is left and which part of the time it is', () => {
    expect(stampOf(paid, now)).toEqual({
      top: 'Enviar até',
      main: '14:28',
      prefix: 'faltam',
      rest: '18 min',
      part: 0.6,
      tone: '',
    })
  })

  it('says how late it is', () => {
    const late = { ...paid, sendBy: '2026-12-03T16:58:00.000Z', late: true }
    expect(stampOf(late, now)).toMatchObject({
      main: '13:58',
      prefix: 'atrasado',
      rest: '12 min',
      part: 0,
      tone: 'is-late',
    })
  })

  it('says when it was sent, with the day when it was not today', () => {
    expect(stampOf({ ...shipped, shippedAt: '2026-12-03T17:05:00.000Z' }, now)).toMatchObject({
      top: 'Enviado às',
      main: '14:05',
      rest: 'hoje',
      part: 1,
    })
    expect(stampOf({ ...shipped, shippedAt: '2026-12-02T17:05:00.000Z' }, now).rest).toBe('ontem')
    const delivered = { ...shipped, status: 'delivered' as const }
    expect(stampOf({ ...delivered, shippedAt: '2026-11-12T13:10:00.000Z' }, now)).toMatchObject({
      main: '10:10',
      rest: '12/11/2026',
    })
  })

  it('never asks to send what was cancelled or has no stock', () => {
    const noStock = { ...shipped, status: 'paid_out_of_stock' as const }
    expect(stampOf(noStock, now)).toMatchObject({
      top: 'Pago às',
      main: '13:58',
      rest: 'sem estoque',
      tone: 'is-back',
    })
    const cancelled = { ...shipped, status: 'cancelled' as const }
    expect(stampOf(cancelled, now)).toMatchObject({
      top: 'Pedido',
      main: 'cancelado',
      tone: 'is-back',
    })
  })

  it('without the store settings there is no time to send it by', () => {
    expect(stampOf({ ...paid, sendBy: null }, now)).toMatchObject({
      top: 'Pago às',
      main: '13:58',
      rest: 'hoje',
    })
  })
})

describe('rowWhen', () => {
  it('of a closed letter: until when, and what is left', () => {
    expect(rowWhen(paid, now, 'to_send')).toEqual({ main: 'até 14:28', rest: 'faltam 18 min' })
    const late = { ...paid, sendBy: '2026-12-01T17:10:00.000Z', late: true }
    expect(rowWhen(late, now, 'to_send').rest).toBe('atrasado 2 dias')
  })

  it('of a list: when it was sent, or the state and the day of the payment', () => {
    const sent = (shippedAt: string) => rowWhen({ ...shipped, shippedAt }, now, 'all')
    expect(sent('2026-12-03T16:47:00.000Z')).toEqual({ main: '13:47', rest: 'enviado hoje' })
    expect(sent('2026-12-02T16:47:00.000Z').rest).toBe('enviado ontem')
    expect(sent('2026-11-28T16:47:00.000Z').rest).toBe('enviado em 28/11')
    expect(rowWhen(paid, now, 'all')).toEqual({ main: 'Para enviar', rest: 'pago às 13:58' })
    const old = { ...shipped, status: 'delivered' as const, paidAt: '2026-11-12T13:02:00.000Z' }
    expect(rowWhen(old, now, 'all')).toEqual({ main: 'Entregue', rest: '12/11/2026' })
    expect(rowWhen({ ...old, status: 'paid_out_of_stock' }, now, 'all').main).toBe(
      'Pago sem estoque',
    )
    expect(rowWhen({ ...old, status: 'cancelled' }, now, 'all').main).toBe('Cancelado')
  })
})

it('writes how much was bought, and only the units in the question', () => {
  const kit = { kind: 'kit' as const, saleUnit: null, quantity: 1, pieces: 3 }
  expect(amountText(kit)).toBe('1\u00a0kit, 3\u00a0peças')
  expect(unitsOnly(kit)).toBe('1 kit')
  const packs = { kind: 'item' as const, saleUnit: 'pacote com 1.000', quantity: 5, pieces: 1 }
  expect(amountText(packs)).toBe('5\u00a0pacotes')
  expect(unitsOnly(packs)).toBe('5 pacotes')
})

it('repeats on the letter only what the buyer wrote last', () => {
  const last = { author: 'buyer' as const }
  expect(buyerSaid({ ...last, text: 'Já posso abrir?' })).toEqual({ text: 'Já posso abrir?' })
  expect(buyerSaid({ ...last, text: '' })).toBe('photo')
  expect(buyerSaid({ ...last, author: 'seller', text: 'Já vai.' })).toBeNull()
  expect(buyerSaid(null)).toBeNull()
})

describe('the addresses of the lists', () => {
  it.each([
    [{ view: 'to_send' }, '/painel'],
    [{ view: 'sent' }, '/painel?ver=enviados'],
    [{ view: 'all' }, '/painel?ver=todos'],
    [
      { view: 'all', search: 'Rafa & Cia', pages: 3 },
      '/painel?ver=todos&busca=Rafa+%26+Cia&paginas=3',
    ],
  ] as const)('%j', (query, href) => {
    expect(panelHref(query)).toBe(href)
    const params = Object.fromEntries(new URL(href, 'http://x').searchParams)
    expect(panelQueryOf(params)).toEqual({ search: '', pages: 1, ...query })
  })

  it('anything else is the first list, or its first page', () => {
    expect(panelQueryOf({ ver: 'refund_due' }).view).toBe('to_send')
    expect(panelQueryOf({ ver: ['todos', 'enviados'] }).view).toBe('to_send')
    for (const paginas of ['0', '-1', '1.5', 'x', '1e9', '99999']) {
      expect(panelQueryOf({ ver: 'todos', paginas }).pages).toBe(1)
    }
    expect(panelQueryOf({ ver: 'todos', busca: ['a', 'b'] }).search).toBe('')
    // Only "Todos" is searched and paged.
    expect(panelQueryOf({ ver: 'enviados', busca: 'a', paginas: '2' })).toEqual({
      view: 'sent',
      search: '',
      pages: 1,
    })
  })
})
