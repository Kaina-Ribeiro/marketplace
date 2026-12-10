// Architecture tests: prove that the import rules of docs/ARCHITECTURE.md are
// enforced by ESLint, and that every server-only module really starts with `import 'server-only'`.
import fs from 'node:fs'
import path from 'node:path'
import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

const eslint = new ESLint()

/** Lints `code` as if it lived at `filePath` and returns the rule ids that fired. */
async function ruleIdsFor(filePath: string, code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result?.messages.map((m) => m.ruleId) ?? []
}

// The first lint loads the configuration and every plugin: over 5 s on a busy machine. It happens here, so
// the limit of each test below is only for its own lint.
beforeAll(() => ruleIdsFor('src/app/page.tsx', ''), 60_000)

const db = `import { db } from '@/db/client'\nexport const x = db\n`

describe('forbidden imports fail lint', () => {
  it.each([
    ['src/app/page.tsx', db, 'no-restricted-imports'],
    ['src/features/catalog/components/Card.tsx', db, 'no-restricted-imports'],
    ['src/features/catalog/domain/filters.ts', db, 'no-restricted-imports'],
    [
      'src/features/catalog/domain/filters.ts',
      `import { headers } from 'next/headers'\nexport const x = headers\n`,
      'no-restricted-imports',
    ],
    [
      'src/features/catalog/domain/filters.ts',
      `import { x } from '@/features/orders/server/queries'\nexport const y = x\n`,
      'no-restricted-imports',
    ],
    [
      'src/features/orders/server/actions.ts',
      `import { Card } from '@/features/catalog/components/Card'\nexport const y = Card\n`,
      'no-restricted-imports',
    ],
    [
      'src/lib/money.ts',
      `import { x } from '@/features/catalog/domain/filters'\nexport const y = x\n`,
      'no-restricted-imports',
    ],
    ['src/lib/money.ts', db, 'no-restricted-imports'],
    [
      'src/features/catalog/domain/filters.ts',
      `export const x = process.env.X\n`,
      'no-restricted-properties',
    ],
    [
      'src/features/catalog/server/actions.ts',
      `import { putObject } from '@/features/media/server/storage'\nexport const y = putObject\n`,
      'no-restricted-imports',
    ],
    [
      'src/app/page.tsx',
      `import { putObject } from '@/features/media/server/storage'\nexport const y = putObject\n`,
      'no-restricted-imports',
    ],
    [
      'src/features/catalog/server/actions.ts',
      `import { putObject } from '../../media/server/storage'\nexport const y = putObject\n`,
      'no-restricted-imports',
    ],
    [
      'src/app/page.tsx',
      `import { putObject } from '../features/media/server/storage'\nexport const y = putObject\n`,
      'no-restricted-imports',
    ],
    // The same rules by relative path: an import that avoids the `@/` alias is still refused.
    [
      'src/features/orders/server/actions.ts',
      `import { Card } from '../../catalog/components/Card'\nexport const y = Card\n`,
      'no-restricted-imports',
    ],
    [
      'src/features/orders/components/Row.tsx',
      `import { Card } from '../../catalog/components/Card'\nexport const y = Card\n`,
      'no-restricted-imports',
    ],
    [
      'src/features/catalog/domain/filters.ts',
      `import { x } from '../../orders/server/queries'\nexport const y = x\n`,
      'no-restricted-imports',
    ],
    [
      'src/features/catalog/domain/filters.ts',
      `import { Card } from '../components/Card'\nexport const y = Card\n`,
      'no-restricted-imports',
    ],
    [
      'src/lib/money.ts',
      `import { x } from '../features/catalog/domain/filters'\nexport const y = x\n`,
      'no-restricted-imports',
    ],
    [
      'src/lib/rate-limit.ts',
      `import { x } from '../features/catalog/domain/filters'\nexport const y = x\n`,
      'no-restricted-imports',
    ],
  ])('%s: %s → %s', async (filePath, code, ruleId) => {
    expect(await ruleIdsFor(filePath, code)).toContain(ruleId)
  })
})

describe('allowed imports pass lint', () => {
  it.each([
    ['src/features/catalog/server/queries.ts', db],
    [
      'src/features/orders/server/actions.ts',
      `import { x } from '@/features/catalog/server/stock'\nexport const y = x\n`,
    ],
    [
      'src/features/orders/domain/order-status.ts',
      `import { x } from '@/features/catalog/domain/filters'\nexport const y = x\n`,
    ],
    [
      'src/features/catalog/server/actions.ts',
      `import { saveImage } from '@/features/media/server/images'\nexport const y = saveImage\n`,
    ],
    [
      'src/features/media/server/images.ts',
      `import { putObject } from './storage'\nexport const y = putObject\n`,
    ],
    // Inside one feature, siblings are imported by relative path.
    [
      'src/features/catalog/server/actions.ts',
      `import { Card } from '../components/Card'\nexport const y = Card\n`,
    ],
    [
      'src/features/catalog/components/list/Grid.tsx',
      `import { Card } from '../../components/Card'\nexport const y = Card\n`,
    ],
    [
      'src/features/catalog/components/List.tsx',
      `import { x } from '../domain/filters'\nexport const y = x\n`,
    ],
    [
      'src/features/orders/domain/order-status.ts',
      `import { x } from '../../catalog/domain/filters'\nexport const y = x\n`,
    ],
    ['src/lib/money.ts', `import { x } from './format'\nexport const y = x\n`],
    ['src/lib/rate-limit.ts', db],
    ['src/lib/health.ts', db],
    ['src/lib/env.ts', `export const x = process.env.X\n`],
  ])('%s: %s', async (filePath, code) => {
    const ruleIds = await ruleIdsFor(filePath, code)
    expect(ruleIds).not.toContain('no-restricted-imports')
    expect(ruleIds).not.toContain('no-restricted-properties')
  })
})

/** Lists every file under `dir` (recursively), as paths relative to the repo root. */
function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

/** Server-only modules: every feature `server/` file plus the infrastructure modules of D3. */
function serverOnlyModules(): string[] {
  const featureServerFiles = walk('src/features').filter(
    (file) =>
      file.split(path.sep).includes('server') &&
      /\.tsx?$/.test(file) &&
      !/\.test\.tsx?$/.test(file),
  )
  const infrastructure = [
    'src/lib/env.ts',
    'src/lib/rate-limit.ts',
    'src/lib/health.ts',
    'src/db/client.ts',
    'src/db/migrate.ts',
  ].filter((file) => fs.existsSync(file))
  return [...featureServerFiles, ...infrastructure]
}

describe('server-only modules', () => {
  it("every server-only module has import 'server-only' as its first import", () => {
    const missing = serverOnlyModules().filter((file) => {
      const firstImport = fs.readFileSync(file, 'utf8').match(/^import\s.*$/m)?.[0] ?? ''
      return !/^import ['"]server-only['"]/.test(firstImport)
    })
    expect(missing).toEqual([])
  })
})

describe('no proxy', () => {
  // With a proxy (or the old middleware), Next.js keeps up to 10 MB of every request body in memory before
  // any route runs, even an anonymous POST to a page (audit 2026-12-09, X02). HSTS is in next.config.ts.
  it('has no src/proxy.ts nor src/middleware.ts', () => {
    const found = ['proxy', 'middleware'].flatMap((name) =>
      ['ts', 'js'].map((ext) => `src/${name}.${ext}`).filter((file) => fs.existsSync(file)),
    )
    expect(found).toEqual([])
  })
})
