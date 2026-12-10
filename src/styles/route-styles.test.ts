// The screens that only some routes draw stay out of the CSS every page waits for (audit 2026-12-09, C01):
// index.css does not import them, and the routes that draw them do, in the cascade order of index.css.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = join(process.cwd(), 'src', 'styles')
const app = join(process.cwd(), 'src', 'app')
const ROUTE_STYLES = ['login', 'checkout', 'orders', 'reviews', 'legal']

/** Every .tsx and .ts of src/app, with its text. */
function appFiles(folder = app): { path: string; text: string }[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return appFiles(path)
    return /\.tsx?$/.test(entry.name) ? [{ path, text: readFileSync(path, 'utf8') }] : []
  })
}

/** The route stylesheets a file imports, in its order. */
const routeImports = (text: string) =>
  [...text.matchAll(/^import '@\/styles\/([a-z-]+)\.css'/gm)]
    .map((match) => match[1]!)
    .filter((name) => ROUTE_STYLES.includes(name))

describe('route stylesheets', () => {
  it('are not in index.css', () => {
    const index = readFileSync(join(styles, 'index.css'), 'utf8')
    for (const name of ROUTE_STYLES) expect(index).not.toContain(`'./${name}.css'`)
  })

  it('are each imported by a route, in the cascade order', () => {
    const files = appFiles()
    for (const name of ROUTE_STYLES) {
      expect(
        files.some((file) => routeImports(file.text).includes(name)),
        name,
      ).toBe(true)
    }
    for (const file of files) {
      const names = routeImports(file.text)
      const inOrder = [...names].sort((a, b) => ROUTE_STYLES.indexOf(a) - ROUTE_STYLES.indexOf(b))
      expect(names, file.path).toEqual(inOrder)
    }
  })
})
