import { describe, expect, it } from 'vitest'
import { orderStatuses } from './order-status'
import {
  isWithinHours,
  orderHref,
  paidLine,
  paymentText,
  progressOf,
  statusChip,
  unitsText,
} from './order-page'

const now = '2026-12-03T18:00:00Z'
const today = '2026-12-03T17:02:00Z'
const before = '2026-11-12T17:02:00Z'

describe('the words of the dates', () => {
  it('are the artboard ones today, and carry the day on any other day', () => {
    expect(paidLine(today, now)).toBe('Pago no Pix às 14:02.')
    expect(paidLine(before, now)).toBe('Pago no Pix em 12/11/2026, às 14:02.')
    expect(paymentText(today, now)).toBe('hoje às 14:02')
    expect(paymentText(before, now)).toBe('12/11/2026 às 14:02')
  })
})

describe('progressOf', () => {
  const dates = { paidAt: today, shippedAt: null, deliveredAt: null }
  const delivery = 'Entrega em até 30 minutos'

  it('a paid order waits for the seller', () => {
    expect(progressOf({ status: 'paid', ...dates }, now, delivery)).toEqual([
      { title: 'Pix aprovado', note: '14:02', state: 'done' },
      { title: 'Enviado no correio do jogo', note: 'O vendedor avisa no chat', state: 'now' },
      { title: 'Entregue', note: delivery, state: 'next' },
    ])
  })

  it('a shipped order waits for the buyer', () => {
    const order = { status: 'shipped' as const, ...dates, shippedAt: '2026-12-03T17:09:00Z' }
    expect(progressOf(order, now, delivery)).toEqual([
      { title: 'Pix aprovado', note: '14:02', state: 'done' },
      { title: 'Enviado no correio do jogo', note: '14:09', state: 'done' },
      { title: 'Entregue', note: delivery, state: 'now' },
    ])
  })

  it('a delivered order is done, with the day of what was not today', () => {
    const order = { paidAt: before, shippedAt: before, deliveredAt: today }
    expect(progressOf({ status: 'delivered', ...order }, now, delivery)).toEqual([
      { title: 'Pix aprovado', note: '12/11/2026, 14:02', state: 'done' },
      { title: 'Enviado no correio do jogo', note: '12/11/2026, 14:02', state: 'done' },
      { title: 'Entregue', note: '14:02', state: 'done' },
    ])
  })

  it.each(['awaiting_payment', 'expired', 'cancelled', 'paid_out_of_stock'] as const)(
    'a %s order has no progress to show',
    (status) => {
      expect(progressOf({ status, ...dates }, now, delivery)).toBeNull()
    },
  )
})

describe('statusChip', () => {
  it('has the words of the artboards', () => {
    expect(orderStatuses.map((status) => [status, statusChip(status).text])).toEqual([
      ['awaiting_payment', 'Aguardando pagamento'],
      ['paid', 'Pix aprovado'],
      ['paid_out_of_stock', 'Item esgotado'],
      ['shipped', 'Enviado no correio do jogo'],
      ['delivered', 'Entregue'],
      ['expired', 'Prazo vencido'],
      ['cancelled', 'Pedido cancelado'],
    ])
  })

  it('tells what waits for the buyer, what is on its way, delivered and over', () => {
    const live = orderStatuses.filter((status) => statusChip(status).tone === 'is-live')
    expect(live).toEqual(['paid', 'shipped'])
    expect(statusChip('delivered').tone).toBe('is-done')
    expect(statusChip('awaiting_payment').tone).toBe('is-wait')
    expect(statusChip('expired').tone).toBe('is-off')
    expect(statusChip('cancelled').tone).toBe('is-off')
  })
})

describe('orderHref', () => {
  it('leads an order without a payment to its Pix page, any other to the order', () => {
    expect(orderHref(1187, 'awaiting_payment')).toBe('/pedido/1187/pix')
    expect(orderHref(1187, 'expired')).toBe('/pedido/1187/pix')
    expect(orderHref(1187, 'paid')).toBe('/pedido/1187')
    expect(orderHref(1187, 'cancelled')).toBe('/pedido/1187')
  })
})

describe('unitsText', () => {
  it.each([
    ['item', 'unidade', 1, 1, '1 unidade'],
    ['item', 'unidade', 3, 1, '3 unidades'],
    ['item', null, 2, 1, '2 unidades'],
    ['item', 'pacote com 1.000', 5, 1, '5 pacotes'],
    ['item', 'pacote com 1.000', 1, 1, '1 pacote'],
    ['kit', null, 1, 3, '1 kit · 3 peças'],
    ['kit', null, 2, 1, '2 kits · 1 peça'],
  ] as const)('%s, %s, %i, %i pieces: %s', (kind, saleUnit, quantity, pieces, text) => {
    expect(unitsText({ kind, saleUnit, quantity, pieces })).toBe(text)
  })
})

describe('isWithinHours', () => {
  const hours = { opensAtHour: 9, closesAtHour: 23 }
  it.each([
    ['08:59', '2026-12-03T11:59:59Z', false],
    ['09:00', '2026-12-03T12:00:00Z', true],
    ['22:59', '2026-12-04T01:59:59Z', true],
    ['23:00', '2026-12-04T02:00:00Z', false],
    ['03:00', '2026-12-04T06:00:00Z', false],
    ['09:00 on a Sunday', '2026-12-06T12:00:00Z', true],
  ])('%s', (_name, at, open) => {
    expect(isWithinHours(at, hours)).toBe(open)
  })
})
