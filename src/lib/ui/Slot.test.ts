// The item slot: which picture waits and which one the browser asks first (audit 2026-12-09, C05).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Slot } from './Slot'

const img = (first: boolean) =>
  renderToStaticMarkup(createElement(Slot, { size: 's-card', src: '/imagens/a/full.webp', first }))

describe('Slot', () => {
  it('asks the picture that opens the page right away and with high priority', () => {
    expect(img(true)).toContain('fetchPriority="high"')
    expect(img(true)).not.toContain('loading=')
  })

  it('lets any other picture wait until it is near the screen', () => {
    expect(img(false)).toContain('loading="lazy"')
    expect(img(false)).not.toContain('fetchPriority')
  })
})
