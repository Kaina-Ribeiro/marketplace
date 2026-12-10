// The panel of the seller and the owner (task 4.3): its own header and menu, without the site's. A screen of
// it is one page.tsx that checks who is asking before it reads, as this layout is not a guard: for anybody
// else it draws nothing around the page, which answers with the login or with the 404.
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { rolesThat } from '@/features/auth/domain/access'
import { getAccountSummary, getCurrentUser } from '@/features/auth/server/session'
import { getPanelCounts } from '@/features/orders/server/panel'
import { PanelBar, PanelHeader } from '@/features/shell/components/PanelHeader'
import { sectionsOf } from '@/features/shell/domain/panel-sections'
import { PhoneKeyboard } from '@/lib/ui/panel/PhoneKeyboard'
import { ToastProvider } from '@/lib/ui/panel/Toast'
// The screens of the shop the panel also draws (the order's chat, the fields, the legal texts), then its own.
import '@/styles/login.css'
import '@/styles/checkout.css'
import '@/styles/orders.css'
import '@/styles/reviews.css'
import '@/styles/legal.css'
import '@/styles/panel-index.css'

export const metadata: Metadata = {
  title: { default: 'Painel do Baú Estelar', template: '%s | Painel do Baú Estelar' },
  robots: { index: false },
}

/** `cover`: the bar at the bottom stands above the iPhone's home line, and its colour goes under it. */
export const viewport: Viewport = { viewportFit: 'cover' }

/** Wraps every screen of the panel. */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser()
  const roles: readonly string[] = rolesThat.usePanel
  if (!user || !roles.includes(user.role)) return children
  const [account, { toSend }] = await Promise.all([getAccountSummary(), getPanelCounts(user)])
  const menu = { sections: sectionsOf(user.role), toSend }
  return (
    <div className="site pn" data-page="inner">
      <ToastProvider>
        <a href="#conteudo" className="it-skip">
          Pular para o conteúdo
        </a>
        <PanelHeader account={account!} {...menu} />
        <main id="conteudo" tabIndex={-1} className="pn-page">
          <div className="pn-band" aria-hidden="true" />
          <div className="pn-main">{children}</div>
        </main>
        <PanelBar {...menu} />
      </ToastProvider>
      <PhoneKeyboard />
    </div>
  )
}
