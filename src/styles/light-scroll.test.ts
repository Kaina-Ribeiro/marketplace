// Scrolling, or only looking at a page, must barely move the graphics card. What draws the screen again on every
// frame comes back with one line of CSS, so the CSS itself is read here (docs/ARCHITECTURE.md, "Light pages").
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stillHover } from '../../postcss-still-hover.mjs'

const folder = join(process.cwd(), 'src/styles')
const css = readdirSync(folder)
  .filter((file) => file.endsWith('.css'))
  .map((file) => readFileSync(join(folder, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
  .join('\n')
const rules = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selector: selector!.trim(),
  body: body!,
}))
/** The rules whose body matches. */
const having = (body: RegExp) =>
  rules.filter((rule) => body.test(rule.body)).map((rule) => rule.selector)

/** What an endless animation may move without drawing anything again. */
const CHEAP = ['transform', 'opacity', 'offset-distance']
/** Approved drawings that move something else. Each one stops when it leaves the screen. */
const PAUSED_OFF_SCREEN = ['dash', 'k-circuit', 'k-flash', 'k-bump']

describe('light pages', () => {
  it('reads the CSS of the shop and of the panel', () => {
    expect(rules.length).toBeGreaterThan(1500)
  })

  it('blurs nothing that scrolls with the page', () => {
    expect(having(/backdrop-filter:\s*(?!none)/)).toEqual([])
  })

  it('has no background fixed to the window', () => {
    expect(having(/background(-attachment)?:[^;]*\bfixed\b/)).toEqual([])
  })

  it('moves without end only what the screen does not draw again', () => {
    const endless = new Set(
      [...css.matchAll(/animation:\s*([^;}]+)/g)]
        .flatMap(([, value]) => value!.split(/,(?![^(]*\))/))
        .filter((animation) => /\binfinite\b/.test(animation))
        .map((animation) => animation.trim().split(/\s+/)[0]!),
    )
    expect(endless.size).toBeGreaterThan(10)
    const heavy = [
      ...css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g),
    ].filter(
      ([, name, steps]) =>
        endless.has(name!) &&
        [...steps!.matchAll(/([\w-]+)\s*:/g)].some(([, property]) => !CHEAP.includes(property!)),
    )
    expect(heavy.map(([, name]) => name).sort()).toEqual([...PAUSED_OFF_SCREEN].sort())
  })

  it('makes every :hover wait for the page to stop', () => {
    const still = ':not(:where(html[data-scrolling] *))'
    expect(stillHover('.card:hover .name')).toBe(`.card:hover .name${still}`)
    expect(stillHover('.a:hover::before')).toBe(`.a:hover${still}::before`)
    expect(stillHover('.a:not(:hover)')).toBe(`.a:not(:hover${still})`)
    expect(stillHover('.card')).toBe('.card')
    expect(stillHover(stillHover('.card:hover'))).toBe(`.card:hover${still}`)
  })
})
