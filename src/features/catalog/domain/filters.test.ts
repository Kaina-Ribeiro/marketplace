import { describe, expect, it } from 'vitest'
import { catalogHref, EMPTY_FILTERS, MAX_SEARCH_LENGTH, parseFilters, searchWords } from './filters'

const categories = ['cristais', 'perolas']

describe('parseFilters', () => {
  it('reads the four parameters', () => {
    expect(
      parseFilters(
        { categoria: 'perolas', qualidade: 'epico', q: ' super dano ', ordem: 'menor-preco' },
        categories,
      ),
    ).toEqual({ category: 'perolas', quality: 'epic', search: 'super dano', sort: 'price-asc' })
  })

  it('opens on everything, best sellers first', () => {
    expect(parseFilters({}, categories)).toEqual(EMPTY_FILTERS)
    expect(EMPTY_FILTERS).toEqual({ category: null, quality: null, search: '', sort: 'popular' })
  })

  it('ignores unknown values instead of failing', () => {
    expect(
      parseFilters(
        { categoria: 'nao-existe', qualidade: 'epic', ordem: 'constructor', outra: 'x' },
        categories,
      ),
    ).toEqual(EMPTY_FILTERS)
  })

  it('takes the first of a repeated parameter', () => {
    expect(
      parseFilters({ categoria: ['cristais', 'perolas'], q: ['a', 'b'] }, categories),
    ).toMatchObject({ category: 'cristais', search: 'a' })
  })

  it('drops control characters from the search and caps its length', () => {
    expect(parseFilters({ q: 'da\u0000no\n4' }, categories).search).toBe('da no 4')
    expect(parseFilters({ q: 'a'.repeat(500) }, categories).search).toHaveLength(MAX_SEARCH_LENGTH)
  })
})

describe('catalogHref', () => {
  it('is the bare address without filters', () => {
    expect(catalogHref(EMPTY_FILTERS)).toBe('/itens')
    expect(catalogHref()).toBe('/itens')
  })

  it('writes only what is set, in a fixed order', () => {
    expect(
      catalogHref({
        sort: 'price-desc',
        search: 'kit & cia',
        quality: 'rare',
        category: 'perolas',
      }),
    ).toBe('/itens?categoria=perolas&qualidade=raro&q=kit+%26+cia&ordem=maior-preco')
  })

  it('round-trips with parseFilters', () => {
    const filters = {
      category: 'perolas',
      quality: 'excellent',
      search: 'pérola 100%',
      sort: 'price-asc',
    } as const
    const params = Object.fromEntries(new URL(catalogHref(filters), 'http://x').searchParams)
    expect(parseFilters(params, categories)).toEqual(filters)
  })
})

describe('searchWords', () => {
  it('splits in words without accents or capitals, as the artboard does', () => {
    expect(searchWords('  Pérola  de DANO ')).toEqual(['perola', 'de', 'dano'])
    expect(searchWords('')).toEqual([])
  })
})
