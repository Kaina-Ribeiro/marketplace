import { describe, expect, it } from 'vitest'
import { pageIndexing, robotsRules, sitemapEntries } from './search-engines'

const site = 'https://marketplace.example'

describe('robotsRules', () => {
  it('keeps every search engine out of a stage that is not production', () => {
    for (const appEnv of ['local', 'staging'] as const) {
      expect(robotsRules(appEnv, site)).toEqual({ rules: { userAgent: '*', disallow: '/' } })
    }
  })

  it('opens the shop in production, keeps private pages out and names the sitemap', () => {
    const robots = robotsRules('production', site)
    expect(robots.sitemap).toBe(`${site}/sitemap.xml`)
    expect(robots.rules.allow).toBe('/')
    expect(robots.rules.disallow).toEqual(
      expect.arrayContaining(['/painel', '/api/', '/pedido/', '/minhas-compras', '/comprar/']),
    )
    expect(robots.rules.disallow).not.toContain('/imagens/')
  })
})

describe('pageIndexing', () => {
  it('says noindex outside production and nothing in production', () => {
    expect(pageIndexing('staging')).toEqual({ index: false, follow: false })
    expect(pageIndexing('local')).toEqual({ index: false, follow: false })
    expect(pageIndexing('production')).toBeUndefined()
  })
})

describe('sitemapEntries', () => {
  it('lists the home, the catalog, the legal pages and each item and kit, with full addresses', () => {
    const entries = sitemapEntries(site, [
      { kind: 'item', slug: 'perola-4' },
      { kind: 'kit', slug: 'kit-dano' },
    ])
    expect(entries.map((entry) => entry.url)).toEqual([
      `${site}/`,
      `${site}/itens`,
      `${site}/item/perola-4`,
      `${site}/kit/kit-dano`,
      `${site}/termos`,
      `${site}/reembolso`,
      `${site}/privacidade`,
    ])
  })
})
