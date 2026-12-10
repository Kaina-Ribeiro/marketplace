import { describe, expect, it } from 'vitest'
import {
  keptCatalogRedirect,
  keptCatalogRewrites,
  NO_FILTER,
  paramsOfKeptPath,
  type AddressRule,
} from './kept-catalog'

/**
 * Where Next.js sends an address, the way it reads `has` and `missing` (the last value of a repeated key, a
 * `value` that must match all of it, its named groups as the destination's `:names`). Null: no rule, so the
 * page of each visit.
 */
function keptPathOf(address: string, rules = keptCatalogRewrites()): string | null {
  const url = new URL(address, 'http://loja.test')
  const matching = rules.flatMap((rule) => {
    if (url.pathname !== rule.source) return []
    const params: Record<string, string> = {}
    const meets = (rule.has ?? []).every(({ key, value }) => {
      const found = url.searchParams.getAll(key).at(-1)
      if (found === undefined) return false
      const match = value === undefined ? [] : found.match(new RegExp(`^${value}$`))
      Object.assign(params, match && 'groups' in match ? match.groups : {})
      return match !== null
    })
    const lacks = (rule.missing ?? []).every(({ key }) => !url.searchParams.has(key))
    if (!meets || !lacks) return []
    return [rule.destination.replace(/:(\w+)/g, (_, name: string) => params[name]!)]
  })
  expect(matching.length, `rules for ${address}`).toBeLessThanOrEqual(1)
  return matching[0] ?? null
}

describe('keptCatalogRewrites', () => {
  it('turns each list the filters make into one kept path, "-" for a filter not used', () => {
    expect(keptPathOf('/itens')).toBe('/itens/-/-/-')
    expect(keptPathOf('/itens?categoria=perolas')).toBe('/itens/perolas/-/-')
    expect(keptPathOf('/itens?ordem=menor-preco')).toBe('/itens/-/-/menor-preco')
    expect(keptPathOf('/itens?qualidade=epico&categoria=pedras-de-fortalecimento')).toBe(
      '/itens/pedras-de-fortalecimento/epico/-',
    )
    expect(keptPathOf('/itens?categoria=perolas&qualidade=raro&ordem=maior-preco')).toBe(
      '/itens/perolas/raro/maior-preco',
    )
  })

  it('has eight rules, one for each set of the three filters', () => {
    expect(keptCatalogRewrites()).toHaveLength(8)
  })

  it('leaves a search to the page of each visit: any text cannot be kept', () => {
    expect(keptPathOf('/itens?q=perola')).toBeNull()
    expect(keptPathOf('/itens?categoria=perolas&q=dano')).toBeNull()
    expect(keptPathOf('/itens?q=')).toBeNull()
  })

  it('leaves a value no filter has to the page of each visit', () => {
    expect(keptPathOf('/itens?categoria=P%C3%A9rolas')).toBeNull()
    expect(keptPathOf('/itens?categoria=-')).toBeNull()
    expect(keptPathOf('/itens?categoria=perolas/../painel')).toBeNull()
    expect(keptPathOf('/itens?qualidade=lendario')).toBeNull()
    expect(keptPathOf('/itens?ordem=menor-precoo')).toBeNull()
  })

  it('touches no other address', () => {
    expect(keptPathOf('/item/perola-de-forca-nivel-4?categoria=perolas')).toBeNull()
    expect(keptPathOf('/itens/perolas/-/-')).toBeNull()
  })
})

describe('keptCatalogRedirect', () => {
  it('sends a kept path typed by hand to the catalog, for now only', () => {
    const rule: AddressRule = keptCatalogRedirect
    expect(rule).toMatchObject({
      source: '/itens/:categoria/:qualidade/:ordem',
      destination: '/itens',
    })
    expect(keptCatalogRedirect.permanent).toBe(false)
  })
})

describe('paramsOfKeptPath', () => {
  it('gives back the filters of the path, without those not used', () => {
    expect(
      paramsOfKeptPath({ categoria: 'perolas', qualidade: NO_FILTER, ordem: 'menor-preco' }),
    ).toEqual({ categoria: 'perolas', ordem: 'menor-preco' })
    expect(
      paramsOfKeptPath({ categoria: NO_FILTER, qualidade: NO_FILTER, ordem: NO_FILTER }),
    ).toEqual({})
  })
})
