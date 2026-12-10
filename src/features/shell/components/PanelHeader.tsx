'use client'
// The header of the panel, with the menu in it; up to 699 px the menu is the bar at the bottom of the screen,
// under the thumb (panel.css).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { AccountSummary } from '@/features/auth/domain/account'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { currentSection, type MenuSection } from '../domain/panel-sections'
import { AccountChip } from './AccountMenu'
import { BrandMark } from './icons'
import { ThemeButton } from './ThemeButton'
import { ToSend } from './ToSend'

/** The sections this person opens; `toSend` is the number on "Pedidos". */
type Menu = { sections: MenuSection[]; toSend: number }

function Links({ sections, toSend, icons }: Menu & { icons?: boolean }) {
  const current = currentSection(
    usePathname(),
    sections.map((section) => section.href),
  )
  return sections.map(({ href, label, icon }) => (
    <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}>
      {icons ? <PanelIcon name={icon} size={24} /> : null}
      {label}
      {href === '/painel' ? <ToSend count={toSend} /> : null}
    </Link>
  ))
}

/** The header of every screen of the panel. */
export function PanelHeader({ account, ...menu }: Menu & { account: AccountSummary }) {
  return (
    <header className="it-hd pn-hd">
      <div className="it-hd-in">
        <Link href="/painel" className="it-brand" aria-label="Painel do Baú Estelar">
          <BrandMark />
          <span>Painel</span>
        </Link>
        <nav className="pn-nav" aria-label="Painel">
          <Links {...menu} />
        </nav>
        <span className="it-sp" />
        <ThemeButton />
        <Link href="/" className="lnk it-hd-wide">
          Ver a loja
        </Link>
        <AccountChip account={account} wideOnly={false} links={<Link href="/">Ver a loja</Link>} />
      </div>
    </header>
  )
}

/** The menu of the phone. */
export function PanelBar(menu: Menu) {
  return (
    <nav className="pn-bar" aria-label="Painel">
      <Links {...menu} icons />
    </nav>
  )
}
