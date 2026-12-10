import { expect, it } from 'vitest'
import { pausedByExpiredPix, pauseText } from './unpaid'

it('pauses every account, but not the demo buyer while the store is in demo mode', () => {
  expect(pausedByExpiredPix('ana@example.com', false)).toBe(true)
  expect(pausedByExpiredPix('ana@example.com', true)).toBe(true)
  expect(pausedByExpiredPix('comprador@marketplace.test', false)).toBe(true)
  expect(pausedByExpiredPix('comprador@marketplace.test', true)).toBe(false)
})

it('says when the next order can be made, in the time of São Paulo', () => {
  const lead = 'Dois Pix seus venceram sem pagamento nas últimas 24 horas. Você pode pedir de novo'
  // 15:00 UTC is noon in São Paulo.
  const noon = new Date('2026-12-09T15:00:00Z')
  expect(pauseText(new Date('2026-12-09T20:20:00Z'), noon)).toBe(`${lead} hoje às 17:20.`)
  expect(pauseText(new Date('2026-12-10T12:05:00Z'), noon)).toBe(`${lead} amanhã às 09:05.`)
  // 23:30 in São Paulo, already the next day in UTC: one in the morning is tomorrow.
  const lateNight = new Date('2026-12-10T02:30:00Z')
  expect(pauseText(new Date('2026-12-10T04:00:00Z'), lateNight)).toBe(`${lead} amanhã às 01:00.`)
})
