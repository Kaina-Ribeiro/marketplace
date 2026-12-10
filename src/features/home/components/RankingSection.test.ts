// What the ranking writes on screen in each mode, with the prototype's words.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { HomeRankingEntry } from '@/features/catalog/server/home'
import { RankingSection } from './RankingSection'

const base: HomeRankingEntry = {
  id: 1,
  kind: 'item',
  slug: 'cristais',
  name: 'Cristais',
  quality: 'common',
  level: null,
  saleUnit: 'pacote',
  attributes: [],
  priceCents: 600,
  availableStock: 9,
  separatePriceCents: null,
  category: { slug: 'cristais', name: 'Cristais' },
  sellerName: 'Lumi',
  pieceRoles: [],
  rating: null,
  image: null,
  position: 1,
  weeklySales: null,
  movement: null,
}
const second = { ...base, id: 2, slug: 'perola', name: 'Pérola', position: 2 }
const third = { ...base, id: 3, slug: 'pet', name: 'Pet', position: 3 }

/** The text of the section, one space between pieces. */
const text = (mode: 'picks' | 'sales', entries: HomeRankingEntry[]) =>
  renderToStaticMarkup(createElement(RankingSection, { ranking: { mode, entries } }))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

describe('RankingSection', () => {
  it('writes the numbers of the week and the ratings it has', () => {
    const shown = text('sales', [
      { ...base, weeklySales: 41, rating: { average: 4.9, count: 37 } },
      {
        ...second,
        weeklySales: 23,
        movement: { kind: 'up', places: 1 },
        rating: { average: 5, count: 21 },
      },
      third,
    ])
    for (const words of [
      'Os itens que mais saíram nos últimos 7 dias, com preço à vista no Pix.',
      'Mais vendido da semana',
      '· 41 vendidos na semana',
      '★ 4,9 (37 avaliações)',
      'Posição Item Na semana Preço',
      '2º ▲ 1',
      '★ 5,0 (21)',
      '23 vendas na semana',
      'Atualizado toda segunda-feira, pelas vendas dos últimos 7 dias',
    ])
      expect(shown).toContain(words)
    // The third has no number: its row goes straight from the category to the price.
    expect(shown).toMatch(/3º Pet Cristais R\$/)
  })

  it('has no trace of them in the picks', () => {
    const shown = text('picks', [base, second])
    expect(shown).toContain('Posição Item Preço')
    expect(shown).not.toMatch(/semana|últimos 7 dias|★|avaliaç|vendas|vendidos na/i)
  })
})

describe('RankingSection pictures', () => {
  it('leaves the alt empty: the name is written next to each picture (audit 2026-12-09, C02)', () => {
    const image = { thumb: '/imagens/a/thumb.webp', full: '/imagens/a/full.webp' }
    const html = renderToStaticMarkup(
      createElement(RankingSection, {
        ranking: { mode: 'picks', entries: [{ ...base, image }, { ...second, image }, third] },
      }),
    )
    expect(html.match(/<img [^>]*>/g)?.length).toBe(2)
    for (const img of html.match(/<img [^>]*>/g) ?? []) expect(img).toContain('alt=""')
  })
})
