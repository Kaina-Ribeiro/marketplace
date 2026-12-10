import { expect, it } from 'vitest'
import { formatNumber } from './number'

it.each([
  [0, '0'],
  [21, '21'],
  [1000, '1.000'],
  [12345, '12.345'],
])('writes %d as %s', (value, text) => {
  expect(formatNumber(value)).toBe(text)
})
