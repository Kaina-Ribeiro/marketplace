// Unit tests for what an item card shows, checked against the showcase of Main.dc.html (the card's
// corner tag, the attributes tooltip, the quality label and the stock line) with the demo items.
import { describe, expect, it } from 'vitest'
import { demoKit, demoShowcaseItems } from '@/features/demo/domain/demo-data'
import {
  cardTag,
  perUnit,
  priceNote,
  qualityClass,
  qualityLabel,
  stockLine,
  tooltipLines,
  unbrokenName,
  type CardFacts,
  countLabel,
} from './card'

const demo = (slug: string): CardFacts => {
  if (slug === demoKit.slug) {
    return { ...demoKit, kind: 'kit', pieceRoles: demoKit.pieces.map((piece) => piece.role) }
  }
  const item = demoShowcaseItems.find((entry) => entry.slug === slug)
  if (!item) throw new Error(`no demo item ${slug}`)
  return { ...item, kind: 'item', pieceRoles: [] }
}

describe('cardTag', () => {
  it.each([
    ['perola-de-furia-nivel-3', 'Nv. 3'],
    ['bau-de-cartao-do-grifo', 'Por unidade'],
    ['pet-brotinho-verde-3-estrelas', '★★★'],
    ['pedra-de-composicao-fenix-nivel-5', 'Por unidade'],
    ['super-estilingue-de-frutas', '7 dias'],
    ['pocao-de-exp-nivel-4', 'Nv. 4'],
    ['kit-ronin-feminino-completo', '3 peças'],
    ['cristais-pacote-com-1000', '×1.000'],
    ['pedra-de-fortalecimento-nivel-5', 'Nv. 5'],
    ['dama-do-orvalho-feminino', null],
    ['super-faca-do-ronin', null],
  ])('%s shows %s', (slug, tag) => expect(cardTag(demo(slug))).toBe(tag))

  it('says nothing of a kit that is still being put together', () => {
    const kit = demo('kit-ronin-feminino-completo')
    expect(cardTag({ ...kit, pieceRoles: ['hat'] })).toBeNull()
  })
})

describe('tooltipLines', () => {
  it('puts the type first, the level after it and the sale unit last', () => {
    expect(tooltipLines(demo('pedra-de-composicao-fenix-nivel-5'))).toEqual([
      { label: 'Tipo', value: 'Pedra de composição' },
      { label: 'Nível', value: '5' },
      { label: 'Venda', value: 'por unidade' },
    ])
    expect(tooltipLines(demo('perola-de-furia-nivel-3'))).toEqual([
      { label: 'Tipo', value: 'Pérola' },
      { label: 'Nível', value: '3' },
      { label: 'Efeito', value: 'aumenta o dano' },
    ])
  })

  it('lists the pieces of a kit', () => {
    expect(tooltipLines(demo('kit-ronin-feminino-completo'))).toEqual([
      { label: 'Tipo', value: 'Kit' },
      { label: 'Peças', value: 'Roupa, Chapéu e Arma' },
    ])
  })

  it('keeps every other attribute in order', () => {
    expect(tooltipLines(demo('coroa-de-estrelas-feminino')).map((line) => line.label)).toEqual([
      'Tipo',
      'Ataque',
      'Defesa',
      'Agilidade',
      'Sorte',
    ])
  })
})

describe('quality', () => {
  it.each([
    ['common', 'Comum', 'q-co'],
    ['rare', 'Raro', 'q-ra'],
    ['excellent', 'Excelente', 'q-ex'],
    ['epic', 'Épico', 'q-ep'],
  ] as const)('%s is "%s" (%s)', (quality, label, className) => {
    expect(qualityLabel(quality)).toBe(label)
    expect(qualityClass(quality)).toBe(className)
  })
})

describe('stockLine', () => {
  it.each([
    [100, { text: 'Em estoque', low: false }],
    [6, { text: 'Em estoque', low: false }],
    [5, { text: 'Restam 5', low: true }],
    [2, { text: 'Restam 2', low: true }],
    [1, { text: 'Resta 1', low: true }],
    [0, null],
  ])('%i units', (units, line) => expect(stockLine(units)).toEqual(line))
})

describe('priceNote', () => {
  it.each([
    ['pacote com 1.000', 'por pacote, à vista no Pix'],
    ['unidade', 'por unidade, à vista no Pix'],
    [null, 'à vista no Pix'],
  ])('%s', (saleUnit, note) => expect(priceNote(saleUnit)).toBe(note))
})

describe('perUnit', () => {
  it('is the price note without the Pix', () => {
    expect(perUnit('pacote com 1.000')).toBe('por pacote')
    expect(perUnit(null)).toBeNull()
  })
})

describe('countLabel', () => {
  it.each([
    [24, '24 itens à venda'],
    [1, '1 item à venda'],
    [0, '0 itens à venda'],
  ])('%i → %s', (count, label) => expect(countLabel(count)).toBe(label))
})

it.each([
  ['Pedra de fortalecimento nível 5', 'Pedra de fortalecimento nível 5'],
  ['Cristais, pacote com 1.000', 'Cristais, pacote com 1.000'],
  ['Kit Ronin Feminino Completo', 'Kit Ronin Feminino Completo'],
])('keeps the last number of "%s" with its word', (name, text) => {
  expect(unbrokenName(name)).toBe(text)
})
