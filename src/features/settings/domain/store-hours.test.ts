import { describe, expect, it } from 'vitest'
import {
  businessHoursText,
  deliveryTimePieces,
  deliveryTimeText,
  isLate,
  offHoursNotice,
  sendBy,
} from './store-hours'

const store = { deliveryMinutes: 30, opensAtHour: 9, closesAtHour: 23 }

describe('the sentences of the store', () => {
  it("are the store's words with today's numbers", () => {
    expect(deliveryTimeText(store)).toBe(
      'Entrega em até 30 minutos, das 9h às 23h. Fora desse horário, a partir das 9h.',
    )
    expect(businessHoursText(store)).toBe('todos os dias, das 9h às 23h')
    expect(offHoursNotice(store)).toBe('Respondemos a partir das 9h')
  })

  it('follow the numbers', () => {
    const other = { deliveryMinutes: 1, opensAtHour: 10, closesAtHour: 22 }
    expect(deliveryTimeText(other)).toBe(
      'Entrega em até 1 minuto, das 10h às 22h. Fora desse horário, a partir das 10h.',
    )
    expect(businessHoursText(other)).toBe('todos os dias, das 10h às 22h')
    expect(offHoursNotice(other)).toBe('Respondemos a partir das 10h')
  })

  it('do not speak of other hours when the store never closes', () => {
    expect(deliveryTimeText({ ...store, opensAtHour: 0, closesAtHour: 24 })).toBe(
      'Entrega em até 30 minutos, a qualquer hora.',
    )
  })

  it('the sentence in pieces, for the screen where its numbers are changed, has the same words', () => {
    for (const minutes of [1, 45]) {
      const other = { deliveryMinutes: minutes, opensAtHour: 10, closesAtHour: 22 }
      const words = deliveryTimePieces(other).map((piece) =>
        typeof piece === 'string' ? piece : `${other[piece.number]}${piece.after}`,
      )
      expect(words.join('')).toBe(deliveryTimeText(other))
    }
    // Also when the store never closes: without the hours there, nobody could change them again.
    expect(deliveryTimePieces({ ...store, opensAtHour: 0, closesAtHour: 24 })).toContainEqual({
      number: 'closesAtHour',
      after: 'h.',
    })
  })
})

/** São Paulo is always 3 hours behind UTC. */
const at = (time: string, day = '2026-12-03') => `${day}T${time}-03:00`
const send = (paidAt: string, hours = store) => sendBy(paidAt, hours).toISOString()
const utc = (date: string) => new Date(date).toISOString()

describe('sendBy', () => {
  it.each([
    ['in the middle of the day', at('14:02:10'), at('14:32:10')],
    ['when the store opens', at('09:00:00'), at('09:30:00')],
    ['with just enough time before closing', at('22:30:00'), at('23:00:00')],
    // Only the minutes in which the store is open count: 10 tonight and 20 tomorrow.
    ['shortly before closing', at('22:50:00'), at('09:20:00', '2026-12-04')],
    ['when the store closes', at('23:00:00'), at('09:30:00', '2026-12-04')],
    ['late at night', at('23:45:00'), at('09:30:00', '2026-12-04')],
    ['before the store opens', at('03:10:00'), at('09:30:00')],
  ])('of an order paid %s', (_when, paidAt, expected) => {
    expect(send(paidAt)).toBe(utc(expected))
  })

  it('goes on for as many days as the minutes need', () => {
    const paidAt = at('09:00:00')
    expect(send(paidAt, { ...store, deliveryMinutes: 14 * 60 * 2 + 5 })).toBe(
      utc(at('09:05:00', '2026-12-05')),
    )
  })

  it('crosses midnight in a store that never closes', () => {
    const hours = { deliveryMinutes: 30, opensAtHour: 0, closesAtHour: 24 }
    expect(send(at('23:50:00'), hours)).toBe(utc(at('00:20:00', '2026-12-04')))
  })
})

it('is late only after the time to send by', () => {
  const due = at('14:32:00')
  expect(isLate(due, at('14:32:00'))).toBe(false)
  expect(isLate(due, at('14:32:01'))).toBe(true)
})
