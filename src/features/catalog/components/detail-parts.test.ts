// The numbers box of the item and kit pages, with the words of Item.dc.html and Kit.dc.html.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Numbers } from './detail-parts'

/** The text of each box. */
const boxes = (units: number, weeklySales: number | null) =>
  renderToStaticMarkup(createElement(Numbers, { units, weeklySales, label: 'Números do item' }))
    .split('</li>')
    .slice(0, -1)
    .map((box) =>
      box
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )

describe('Numbers', () => {
  it('shows the sales of the week before the units left', () => {
    expect(boxes(3, 23)).toEqual(['23 vendas na semana', '3 disponíveis'])
    expect(boxes(1, 1)).toEqual(['1 venda na semana', '1 disponível'])
  })

  it('shows only the units left without a weekly number', () => {
    expect(boxes(3, null)).toEqual(['3 disponíveis'])
  })
})
