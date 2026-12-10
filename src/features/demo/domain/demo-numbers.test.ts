import { expect, it } from 'vitest'
import { demoKit, demoShowcaseItems } from './demo-data'
import { demoWeeks } from './demo-numbers'

it('has weekly sales for the 8 ranked items, falling with the position', () => {
  const ranked = [...demoShowcaseItems, demoKit]
    .filter((item) => item.rankingPosition !== null)
    .sort((a, b) => a.rankingPosition! - b.rankingPosition!)
  expect(ranked.map((item) => demoWeeks[item.slug]?.sales)).toEqual([41, 23, 19, 15, 12, 11, 9, 6])
  expect(Object.keys(demoWeeks)).toHaveLength(8)
})
