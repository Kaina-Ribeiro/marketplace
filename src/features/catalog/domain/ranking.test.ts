// What the buttons of "Mais vendidos" do to the list.
import { describe, expect, it } from 'vitest'
import { movedInRanking, putBackInRanking } from './ranking'

describe('movedInRanking', () => {
  it('changes places with the one above or under it', () => {
    expect(movedInRanking([1, 2, 3], 3, -1)).toEqual([1, 3, 2])
    expect(movedInRanking([1, 2, 3], 1, 1)).toEqual([2, 1, 3])
  })

  it('stays as it is at either end, and for an item that is not there', () => {
    const list = [1, 2, 3]
    expect(movedInRanking(list, 1, -1)).toBe(list)
    expect(movedInRanking(list, 3, 1)).toBe(list)
    expect(movedInRanking(list, 9, 1)).toBe(list)
  })
})

describe('putBackInRanking, the "Desfazer" of an item that was taken out', () => {
  it('gives its place back, with what changed meanwhile', () => {
    expect(putBackInRanking([1, 3], [1, 2, 3], 2)).toEqual([1, 2, 3])
    expect(putBackInRanking([3, 1], [1, 2, 3], 2)).toEqual([3, 2, 1])
    expect(putBackInRanking([], [1, 2, 3], 3)).toEqual([3])
  })

  it('is the list of before when another one took the last place', () => {
    const before = [1, 2, 3, 4, 5, 6, 7, 8]
    expect(putBackInRanking([1, 2, 3, 4, 5, 6, 7, 9], before, 8)).toEqual(before)
  })

  it('changes nothing when the item is there again', () => {
    const list = [2, 1]
    expect(putBackInRanking(list, [1, 2], 2)).toBe(list)
  })
})
