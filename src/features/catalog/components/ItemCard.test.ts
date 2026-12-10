// What a screen reader hears of an item card (audit 2026-12-09, C02): the name once, no lone initial.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CatalogCard } from '../server/cards'
import { ItemCard } from './ItemCard'

const card: CatalogCard = {
  id: 1,
  kind: 'item',
  slug: 'perola',
  name: 'Pérola',
  quality: 'rare',
  level: null,
  saleUnit: null,
  attributes: [],
  priceCents: 600,
  availableStock: 3,
  separatePriceCents: null,
  category: { slug: 'perolas', name: 'Pérolas' },
  sellerName: 'Lumi',
  pieceRoles: [],
  rating: null,
  image: { thumb: '/imagens/a/thumb.webp', full: '/imagens/a/full.webp' },
}

describe('ItemCard', () => {
  const html = renderToStaticMarkup(createElement(ItemCard, { card }))

  it('leaves the picture without alt, since the name is written in the same link', () => {
    expect(html).toMatch(/<img [^>]*alt=""/)
  })

  it('hides the seller initial from screen readers', () => {
    expect(html).toContain('<span class="av" aria-hidden="true">L</span>')
  })
})
