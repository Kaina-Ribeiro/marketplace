import { describe, expect, it } from 'vitest'
import { clockText, msToNextSecond } from './countdown'

it.each([
  [900, '15:00'],
  [61, '01:01'],
  [9, '00:09'],
  [0, '00:00'],
  [-3, '00:00'],
  [6000, '100:00'],
])('%d seconds read %s', (seconds, text) => expect(clockText(seconds)).toBe(text))

describe('msToNextSecond', () => {
  it('wakes the countdown when the shown second changes, once a second', () => {
    expect(msToNextSecond(0)).toBe(1000)
    expect(msToNextSecond(250)).toBe(750)
    expect(msToNextSecond(999)).toBe(1)
    expect(msToNextSecond(3000)).toBe(1000)
  })
})
