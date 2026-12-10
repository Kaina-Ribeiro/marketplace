// Unit tests of the panel's menu: who sees which section, and which one a page belongs to.
import { expect, it } from 'vitest'
import { currentSection, sectionsOf, storePages } from './panel-sections'

it('shows the orders and the items to who works in the store, the store only to the owner, and nothing to a buyer', () => {
  expect(sectionsOf('seller').map((section) => section.label)).toEqual(['Pedidos', 'Itens'])
  expect(sectionsOf('owner').map((section) => section.label)).toEqual(['Pedidos', 'Itens', 'Loja'])
  expect(sectionsOf('buyer')).toEqual([])
})

it.each([
  ['/painel', '/painel'],
  ['/painel/pedido/1187', '/painel'],
  ['/painel/itens', '/painel/itens'],
  ['/painel/itens/3', '/painel/itens'],
  ['/painel/itens-novos', '/painel'],
  ['/itens', null],
])('%s is of the section %s', (path, section) => {
  expect(currentSection(path, ['/painel', '/painel/itens'])).toBe(section)
})

it('every page of the store is of the section "Loja"', () => {
  for (const { href } of storePages) {
    expect(currentSection(href, ['/painel', '/painel/loja'])).toBe('/painel/loja')
  }
})
