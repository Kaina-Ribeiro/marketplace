import { describe, expect, it } from 'vitest'
import {
  attributeRows,
  availableLabel,
  itemHref,
  itemOfPath,
  itemSummary,
  moreItemsTitle,
  oneUnitLabel,
  qualityLine,
} from './item-page'

const pearl = {
  quality: 'excellent' as const,
  level: 4,
  saleUnit: 'unidade',
  attributes: [
    { label: 'Tipo', value: 'Pérola' },
    { label: 'Efeito', value: 'aumenta o dano' },
  ],
}

describe('itemHref', () => {
  it('sends a kit to the kit page and the rest to the item page', () => {
    expect(itemHref({ kind: 'item', slug: 'bencao-celeste' })).toBe('/item/bencao-celeste')
    expect(itemHref({ kind: 'kit', slug: 'kit-ronin' })).toBe('/kit/kit-ronin')
  })
})

describe('itemOfPath', () => {
  it('reads the item or kit an address shows, with or without a query', () => {
    expect(itemOfPath('/item/bencao-celeste')).toEqual({ kind: 'item', slug: 'bencao-celeste' })
    expect(itemOfPath('/kit/kit-ronin?x=1')).toEqual({ kind: 'kit', slug: 'kit-ronin' })
    expect(itemOfPath('/item/bencao-celeste#a')).toEqual({ kind: 'item', slug: 'bencao-celeste' })
  })

  it('reads the checkout, which is the same for both', () => {
    expect(itemOfPath('/comprar/kit-ronin?qtd=2')).toEqual({ kind: 'any', slug: 'kit-ronin' })
  })

  it.each(['/', '/itens', '/item', '/item/', '/item/a/b', '/itens?x=/item/a', '/outro/item/a'])(
    'is null for %s',
    (path) => expect(itemOfPath(path)).toBeNull(),
  )
})

describe('oneUnitLabel', () => {
  it('says what one unit of the item is', () => {
    expect(oneUnitLabel({ kind: 'item', saleUnit: 'unidade' })).toBe('1 unidade')
    expect(oneUnitLabel({ kind: 'item', saleUnit: 'pacote com 1.000' })).toBe('1 pacote com 1.000')
    expect(oneUnitLabel({ kind: 'item', saleUnit: null })).toBe('1 unidade')
    expect(oneUnitLabel({ kind: 'kit', saleUnit: null })).toBe('1 kit')
  })
})

describe('attributeRows', () => {
  it('opens the tooltip on the page: quality, type, level, then the rest', () => {
    expect(attributeRows(pearl)).toEqual([
      { label: 'Qualidade', value: 'Excelente' },
      { label: 'Tipo', value: 'Pérola' },
      { label: 'Nível', value: '4' },
      { label: 'Efeito', value: 'aumenta o dano' },
    ])
  })
})

describe('the small texts', () => {
  it('names the quality, with the level when there is one', () => {
    expect(qualityLine('excellent', 4)).toBe('Excelente · Nv. 4')
    expect(qualityLine('epic', null)).toBe('Épico')
  })

  it('counts the units left', () => {
    expect(availableLabel(1)).toBe('disponível')
    expect(availableLabel(3)).toBe('disponíveis')
    expect(availableLabel(0)).toBe('disponíveis')
  })

  it('titles the row of other items', () => {
    expect(moreItemsTitle('Pérolas')).toBe('Mais pérolas à venda')
    expect(moreItemsTitle(null)).toBe('Mais itens à venda')
  })

  it('describes the item for search results with its own data', () => {
    expect(
      itemSummary({
        name: 'Pérola de Força nível 4',
        priceCents: 1800,
        quality: 'excellent',
        sellerName: 'Lumi',
      }),
    ).toBe(
      'Pérola de Força nível 4 por R$ 18,00 no Pix. Qualidade: Excelente. Vendido por Lumi. Chega no correio do jogo.',
    )
  })
})
