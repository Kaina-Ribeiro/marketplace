// robots.txt (audit 2026-12-09, E04 and E06). Read on each request, not at the build: the Docker image is
// built once (with APP_ENV=local) for staging and production, and only production opens to search engines.
import type { MetadataRoute } from 'next'
import { robotsRules } from '@/features/shell/domain/search-engines'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

/** What each search engine may read. */
export default function robots(): MetadataRoute.Robots {
  return robotsRules(env.appEnv, env.siteUrl)
}
