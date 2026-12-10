// The site's header and footer around a kept page of the store (src/app/(store)/, src/lib/store-cache.ts):
// the same for everyone, so it reads nothing of the visit. Who is logged in comes in the browser
// (StoreHeader.tsx); the footer's store settings are kept with the page and renewed with it. KeptPagesFresh.tsx
// keeps the browser's copies of these pages no older than the server's.
import type { ReactNode } from 'react'
import { getSettings } from '@/features/settings/server/queries'
import { env } from '@/lib/env'
import { STORE_REVALIDATE } from '@/lib/store-cache'
import { KeptPagesFresh } from './KeptPagesFresh'
import { SiteFooter } from './SiteFooter'
import { SitePage } from './SitePage'
import { StoreHeader } from './StoreHeader'

/** Wraps a kept page. While `next build` runs (no database) the footer goes without the settings. */
export async function StoreFrame({ children }: { children: ReactNode }) {
  const settings = env.building ? null : await getSettings()
  return (
    <SitePage>
      <a href="#conteudo" className="it-skip">
        Pular para o conteúdo
      </a>
      <StoreHeader />
      <main id="conteudo" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter settings={settings} />
      <KeptPagesFresh seconds={STORE_REVALIDATE} />
    </SitePage>
  )
}
