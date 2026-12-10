// A touch leaves :hover on until the next touch: a tip stays open over the next card and a button stays lit.
// So every :hover of the site is inside `@media (hover: hover)`, which only a mouse answers.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** The selectors with :hover that no `@media (hover: hover)` holds. */
function looseHovers(css: string): string[] {
  const loose: string[] = []
  const open: string[] = []
  let text = ''
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (char === '{') {
      const opener = text.trim()
      if (
        opener.includes(':hover') &&
        !open.some((outer) => /^@media.*\(hover: hover\)/.test(outer))
      )
        loose.push(opener)
      open.push(opener)
    }
    if (char === '}') open.pop()
    text = '{};'.includes(char) ? '' : text + char
  }
  return loose
}

describe('hover', () => {
  it('finds a :hover that a touch would leave on', () => {
    expect(looseHovers('.a:hover { color: red }')).toEqual(['.a:hover'])
    expect(looseHovers('@media (hover: hover) { .a:hover { color: red } }')).toEqual([])
    expect(looseHovers('@media (max-width: 9px) { .a { b: c; } .d:hover { e: f } }')).toEqual([
      '.d:hover',
    ])
  })

  const folder = join(process.cwd(), 'src/styles')
  const files = readdirSync(folder).filter((file) => file.endsWith('.css'))
  it.each(files)('%s keeps every :hover for a mouse', (file) => {
    expect(looseHovers(readFileSync(join(folder, file), 'utf8'))).toEqual([])
  })
})
