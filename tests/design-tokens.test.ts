// The design tokens reach the CSS only through `pnpm tokens` (scripts/build-tokens.ts), which
// writes src/styles/tokens.css from the prototype's tokens.json. These tests keep the committed
// file in step with the JSON and check the light/dark split the theme button relies on.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  FONT_VARIABLE,
  buildTokensCss,
  type DesignTokens,
  tokensJsonPath,
  tokensCssPath,
} from '../scripts/design-tokens'

const json = JSON.parse(readFileSync(tokensJsonPath, 'utf8')) as DesignTokens
const css = buildTokensCss(json)

/** The declarations inside the first block that starts with `selector {`. */
function block(source: string, selector: string): Map<string, string> {
  const start = source.indexOf(`${selector} {`)
  expect(start, `block ${selector}`).toBeGreaterThanOrEqual(0)
  const body = source.slice(start, source.indexOf('}', start))
  return new Map([...body.matchAll(/--([\w-]+): ([^;]+);/g)].map((m) => [m[1] ?? '', m[2] ?? '']))
}

describe('design tokens', () => {
  it('the committed tokens.css is what `pnpm tokens` makes from tokens.json', () => {
    expect(readFileSync(tokensCssPath, 'utf8')).toBe(css)
  })

  it('puts every token on :root with its light value', () => {
    const root = block(css, ':root')
    for (const token of json.color.tokens) {
      expect(root.get(token.name), token.name).toBe(token.value.light)
    }
    for (const group of [json.spacing, json.radius, json.size]) {
      for (const token of group.tokens) expect(root.get(token.name), token.name).toBe(token.value)
    }
    for (const token of json.shadow.tokens) {
      const light = typeof token.value === 'string' ? token.value : token.value.light
      expect(root.get(token.name), token.name).toBe(light)
    }
  })

  it('overrides exactly the tokens that have a dark value under [data-theme="dark"]', () => {
    const dark = block(css, "[data-theme='dark']")
    const expected = [
      ...json.color.tokens.flatMap((t) => (t.value.dark ? [[t.name, t.value.dark] as const] : [])),
      ...json.shadow.tokens.flatMap((t) =>
        typeof t.value !== 'string' && t.value.dark ? [[t.name, t.value.dark] as const] : [],
      ),
    ]
    expect(dark.size).toBe(expected.length)
    for (const [name, value] of expected) expect(dark.get(name), name).toBe(value)
  })

  it('points --font-sans at the self-hosted font first', () => {
    const fontSans = block(css, ':root').get('font-sans')
    expect(fontSans).toBe(`var(${FONT_VARIABLE}), ${json.type.families.sans}`)
  })
})
