// Unit tests of the panel's item list: the state of each one, the search and the counters.
import { expect, it } from 'vitest'
import {
  bagOrder,
  countItems,
  countTabs,
  filterItems,
  inTab,
  itemState,
  nameEnds,
  pieceLeft,
  saleFacts,
} from './panel-items'

const item = (name: string, category: string, availableStock: number, active = true) => ({
  name,
  category,
  availableStock,
  active,
})
const items = [
  item('Cristais, pacote com 1.000', 'Cristais', 100),
  item('Pérola de Força nível 4', 'Pérolas', 3),
  item('Bênção Celeste', 'Evolução', 0),
  item('Baú de Cartão do Grifo', 'Cartas', 0, false),
]
const names = (filter: Parameters<typeof filterItems>[1]) =>
  filterItems(items, filter).map((found) => found.name.split(' ')[0])

it('says the state; hidden comes before sold out', () => {
  expect(items.map(itemState)).toEqual(['onSale', 'low', 'soldOut', 'hidden'])
  expect(itemState({ active: true, availableStock: 5 })).toBe('low')
  expect(itemState({ active: true, availableStock: 6 })).toBe('onSale')
})

it('counts what each filter shows', () => {
  expect(countItems(items)).toEqual({ all: 4, onSale: 1, low: 1, soldOut: 1, hidden: 1 })
  expect(countItems([])).toEqual({ all: 0, onSale: 0, low: 0, soldOut: 0, hidden: 0 })
})

it('filters by state and searches name and category without accents', () => {
  expect(names({})).toHaveLength(4)
  expect(names({ state: 'hidden' })).toEqual(['Baú'])
  expect(names({ search: 'perola' })).toEqual(['Pérola'])
  expect(names({ search: ' NIVEL forca ' })).toEqual(['Pérola'])
  expect(names({ search: 'evolucao' })).toEqual(['Bênção'])
  expect(names({ state: 'soldOut', search: 'cristais' })).toEqual([])
})

it('puts what ran out first, then what is about to, and the hidden ones last', () => {
  const bag = [
    { id: 1, active: true, availableStock: 100 },
    { id: 2, active: false, availableStock: 0 },
    { id: 3, active: true, availableStock: 1 },
    { id: 4, active: true, availableStock: 0 },
    { id: 5, active: false, availableStock: 9 },
    { id: 6, active: true, availableStock: 1 },
  ]
  expect(bagOrder(bag)).toEqual([4, 3, 6, 1, 2, 5])
})

it('shows what ran out together with the low stock', () => {
  expect(countTabs(items)).toEqual({ all: 4, low: 2, hidden: 1 })
  expect(items.filter((each) => inTab(each, 'low')).map((each) => each.name)).toEqual([
    'Pérola de Força nível 4',
    'Bênção Celeste',
  ])
  expect(items.filter((each) => inTab(each, 'all'))).toHaveLength(4)
  expect(items.filter((each) => inTab(each, 'hidden'))).toEqual([items[3]])
})

it.each([
  ['Pedra de fortalecimento nível 5', ['Pedra de fortalecimento', ' ', 'nível 5']],
  ['Pet Golem Pequeno, 3 estrelas', ['Pet Golem Pequeno', ', ', '3 estrelas']],
  ['Coroa de Estrelas (feminino)', ['Coroa de Estrelas', ' ', '(feminino)']],
  ['Pérola nível 4 (7 dias)', ['Pérola', ' ', 'nível 4 (7 dias)']],
  // Not "pacote com 1.000": on a phone its line has no room for the number, which is what tells two packs apart.
  ['Cristais, pacote com 1.000', ['Cristais, pacote', ' ', 'com 1.000']],
  ['Cristais, pacote promocional com 10.000', ['Cristais, pacote promocional', ' ', 'com 10.000']],
  ['Pergaminho de Evolução 12', ['Pergaminho de Evolução', ' ', '12']],
  ['Super Faca do Ronin', null],
  ['Kit', null],
])('keeps the end of "%s" when its start is cut', (name, parts) => {
  expect(nameEnds(name)).toEqual(parts && { start: parts[0], gap: parts[1], end: parts[2] })
})

it('says what the buyer reads: the pack, then the attributes', () => {
  const type = { label: 'Tipo', value: 'Moeda do jogo' }
  expect(saleFacts({ saleUnit: 'pacote com 1.000', attributes: [type] })).toEqual([
    { label: 'Vendido por', value: 'pacote com 1.000' },
    type,
  ])
  expect(saleFacts({ saleUnit: 'unidade', attributes: [type] })).toEqual([type])
  expect(saleFacts({ saleUnit: null, attributes: Array(8).fill(type) })).toHaveLength(5)
})

it('says what is left of a piece', () => {
  expect([0, 1, 3, 1000].map(pieceLeft)).toEqual([
    'esgotado',
    'resta 1',
    'restam 3',
    'restam 1.000',
  ])
})
