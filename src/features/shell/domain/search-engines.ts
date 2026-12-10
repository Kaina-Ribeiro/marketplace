// What search engines may read (audit 2026-12-09, E04 and E06): robots.txt, the noindex of a stage that
// is not production, and the sitemap. Pure: src/app/robots.ts, sitemap.ts and the root layout give it
// APP_ENV and the site's address, read on each request (the Docker image is built once for every stage).
import { itemHref } from '@/features/catalog/domain/item-page'
import { legalPages } from '@/features/legal/domain/legal-pages'

type AppEnv = 'local' | 'staging' | 'production'

/** The shape of Next.js `MetadataRoute.Robots` this site uses. */
export type RobotsRules = {
  rules: { userAgent: string; allow?: string; disallow: string | string[] }
  sitemap?: string
}

/** Pages of one person (an order, the checkout, the login, the panel) and the API: nothing to index. */
const PRIVATE_PATHS = ['/painel', '/api/', '/pedido/', '/minhas-compras', '/comprar/', '/entrar']

/**
 * robots.txt. Outside production (staging is public and full of made-up reviews and sales) every engine
 * stays out; production opens the shop and keeps the private pages out.
 */
export function robotsRules(appEnv: AppEnv, siteUrl: string): RobotsRules {
  if (appEnv !== 'production') return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}

/**
 * The `robots` metadata of every page: noindex outside production (an engine that ignores robots.txt,
 * or reached a page by a link, still leaves it out); in production each page decides.
 */
export function pageIndexing(appEnv: AppEnv): { index: false; follow: false } | undefined {
  return appEnv === 'production' ? undefined : { index: false, follow: false }
}

/** One address of the sitemap. */
export type SitemapEntry = { url: string }

/** The public pages: the home, the catalog without filters, each active item and kit, the legal texts. */
export function sitemapEntries(
  siteUrl: string,
  items: readonly { kind: 'item' | 'kit'; slug: string }[],
): SitemapEntry[] {
  const paths = [
    '/',
    '/itens',
    ...items.map(itemHref),
    ...Object.values(legalPages).map((page) => page.path),
  ]
  return paths.map((path) => ({ url: `${siteUrl}${path}` }))
}
