// sitemap.xml (audit 2026-12-09, E04): the public pages and every active item and kit of the current game
// server. Read on each request: the build has no database, and a new item shows the same minute.
import type { MetadataRoute } from 'next'
import { getItemPaths } from '@/features/catalog/server/item-page'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { sitemapEntries } from '@/features/shell/domain/search-engines'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

/** The addresses a search engine should know. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const gameServer = await getCurrentGameServer()
  const items = gameServer ? await getItemPaths(gameServer.id) : []
  return sitemapEntries(env.siteUrl, items)
}
