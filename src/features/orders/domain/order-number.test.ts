import { expect, it } from 'vitest'
import { parseOrderNumber } from './order-number'

it('reads the number of an order from the address', () => {
  expect(parseOrderNumber('1187')).toBe(1187)
})

it.each(['', '0', '01187', '-1', '1.5', '1187 ', 'abc', '1e3', '9999999999'])(
  'refuses %j',
  (value) => {
    expect(parseOrderNumber(value)).toBeNull()
  },
)
