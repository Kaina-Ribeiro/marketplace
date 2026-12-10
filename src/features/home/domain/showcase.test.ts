// Unit tests for the home's showcase rules, as the script of Main.dc.html behaves: a category
// toggles the filter, the count says "N itens à venda", 12 cards show until "Ver todos", and the
// kit's "Você economiza" counts up to the difference.
import { describe, expect, it } from 'vitest'
import { ALL, SHOWCASE_PREVIEW, nextFilter, savingsAt, showcaseView } from './showcase'

const cards = Array.from({ length: 24 }, (_, index) => ({
  slug: `item-${index}`,
  category: { slug: index % 3 === 0 ? 'perolas' : 'cartas' },
}))

describe('nextFilter', () => {
  it('picks a category, and clicking it again shows everything', () => {
    expect(nextFilter(ALL, 'perolas')).toBe('perolas')
    expect(nextFilter('perolas', 'cartas')).toBe('cartas')
    expect(nextFilter('perolas', 'perolas')).toBe(ALL)
  })
})

describe('showcaseView', () => {
  it('shows the first 12 of everything until "Ver todos" is pressed', () => {
    const view = showcaseView(cards, ALL, false)
    expect(view.matching).toBe(24)
    expect(view.items.filter((entry) => entry.shown)).toHaveLength(SHOWCASE_PREVIEW)
    expect(view.moreButton).toBe(true)
    expect(view.items.slice(12).every((entry) => !entry.shown)).toBe(true)
  })

  it('shows everything after "Ver todos"', () => {
    const view = showcaseView(cards, ALL, true)
    expect(view.items.every((entry) => entry.shown)).toBe(true)
    expect(view.moreButton).toBe(false)
  })

  it('shows every card of the chosen category, without the "Ver todos" button', () => {
    const view = showcaseView(cards, 'perolas', false)
    expect(view.matching).toBe(8)
    expect(view.items.filter((entry) => entry.shown).map((entry) => entry.card.slug)).toEqual(
      cards.filter((card) => card.category.slug === 'perolas').map((card) => card.slug),
    )
    expect(view.moreButton).toBe(false)
  })

  it('has no "Ver todos" button when everything fits', () => {
    expect(showcaseView(cards.slice(0, 12), ALL, false).moreButton).toBe(false)
  })

  it('matches nothing for a category without cards (the empty state)', () => {
    expect(showcaseView(cards, 'pets', false).matching).toBe(0)
  })
})

describe('savingsAt', () => {
  it('counts from R$ 0,00 to the whole difference with a cubic ease-out', () => {
    expect(savingsAt(2001, 0)).toBe('R$ 0,00')
    expect(savingsAt(2001, 1)).toBe('R$ 20,01')
    // 1 - (1 - 0.5)^3 = 0.875 of R$ 20,01 = R$ 17,51
    expect(savingsAt(2001, 0.5)).toBe('R$ 17,51')
  })

  it('stays inside 0 and the whole difference', () => {
    expect(savingsAt(2001, -1)).toBe('R$ 0,00')
    expect(savingsAt(2001, 2)).toBe('R$ 20,01')
  })
})
