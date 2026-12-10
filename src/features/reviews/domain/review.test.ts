import { describe, expect, it } from 'vitest'
import {
  cleanReview,
  isSameReview,
  MAX_COMMENT_LENGTH,
  publicName,
  starRow,
  starsLabel,
  starsPickLabel,
} from './review'

describe('cleanReview', () => {
  it('takes whole stars from 1 to 5, with or without a comment', () => {
    for (const stars of [1, 2, 3, 4, 5]) {
      expect(cleanReview({ stars, comment: '' })).toEqual({ stars, comment: null })
    }
    expect(cleanReview({ stars: 5 })).toEqual({ stars: 5, comment: null })
    expect(cleanReview({ stars: 4, comment: '  Chegou rápido.  ' })).toEqual({
      stars: 4,
      comment: 'Chegou rápido.',
    })
  })

  it.each([0, 6, -1, 4.5, '5', null, undefined, NaN, true])('refuses %s stars', (stars) => {
    expect(cleanReview({ stars, comment: 'Oi' })).toBeNull()
  })

  it.each([null, undefined, 'texto', 5, []])('refuses %s as a review', (body) => {
    expect(cleanReview(body)).toBeNull()
  })

  it('stores no comment when there is nothing to read in it', () => {
    expect(cleanReview({ stars: 5, comment: ' \n​ ' })).toEqual({ stars: 5, comment: null })
  })

  it('keeps line breaks, but never more than one empty line', () => {
    expect(cleanReview({ stars: 5, comment: 'Um\r\nDois\n\n \n\nTrês' })?.comment).toBe(
      'Um\nDois\n\nTrês',
    )
  })

  it('refuses a comment above 500 characters, a NUL and what is not a text', () => {
    const longest = 'a'.repeat(MAX_COMMENT_LENGTH)
    expect(MAX_COMMENT_LENGTH).toBe(500)
    expect(cleanReview({ stars: 5, comment: longest })?.comment).toBe(longest)
    expect(cleanReview({ stars: 5, comment: `${longest}a` })).toBeNull()
    expect(cleanReview({ stars: 5, comment: 'a\0b' })).toBeNull()
    expect(cleanReview({ stars: 5, comment: 12 })).toBeNull()
  })
})

describe('publicName', () => {
  it('is the Discord display name, as it is', () => {
    expect(publicName('Rafa_OB', false)).toBe('Rafa_OB')
    expect(publicName('Lu Neves', false)).toBe('Lu Neves')
  })

  it('never shows the family name a Google account brings', () => {
    expect(publicName('Maria Clara de Souza', true)).toBe('Maria S.')
    expect(publicName('  Ana   souza ', true)).toBe('Ana S.')
    expect(publicName('Rafa', true)).toBe('Rafa')
  })

  it('never shows an e-mail that a provider gave as the name', () => {
    expect(publicName('ana.souza@example.com', false)).toBe('Comprador')
    expect(publicName('ana.souza@example.com', true)).toBe('Comprador')
    expect(publicName('  ', false)).toBe('Comprador')
  })
})

describe('the words of the stars', () => {
  it('are the ones of the artboard', () => {
    expect(starsLabel(5)).toBe('5 de 5 estrelas')
    expect(starsPickLabel(1)).toBe('1 estrela de 5')
    expect(starsPickLabel(4)).toBe('4 estrelas de 5')
    expect(starRow(4)).toEqual({ on: '★★★★', off: '★' })
    expect(starRow(5)).toEqual({ on: '★★★★★', off: '' })
  })
})

describe('isSameReview', () => {
  it('compares what the person wrote', () => {
    const review = { stars: 5, comment: 'Oi' }
    expect(isSameReview(review, { stars: 5, comment: 'Oi' })).toBe(true)
    expect(isSameReview(review, { stars: 4, comment: 'Oi' })).toBe(false)
    expect(isSameReview(review, { stars: 5, comment: null })).toBe(false)
  })
})
