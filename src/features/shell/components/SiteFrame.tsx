// The site's header and footer around a live page (src/app/(site)/): drawn on each visit, with who is logged
// in. A kept page of the store has StoreFrame.tsx instead.
import { connection } from 'next/server'
import type { ReactNode } from 'react'
import { getSettings } from '@/features/settings/server/queries'
import { getHeaderState } from '../server/header'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { SitePage } from './SitePage'

/**
 * The header shows who is logged in and the footer the store settings, so it renders on each request
 * (`connection()`): the Docker build has no database to read at build time.
 */
export async function SiteFrame({ children }: { children: ReactNode }) {
  await connection()
  const [settings, { account, panel }] = await Promise.all([getSettings(), getHeaderState()])
  return (
    <SitePage>
      <a href="#conteudo" className="it-skip">
        Pular para o conteúdo
      </a>
      <SiteHeader account={account} panel={panel} />
      <main id="conteudo" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter settings={settings} />
    </SitePage>
  )
}
