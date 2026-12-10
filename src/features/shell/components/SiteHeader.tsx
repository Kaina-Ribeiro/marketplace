'use client'
// Site header, with the words and order of the artboards: "Entrar com Discord" for a visitor, the
// account (AccountMenu.tsx) for who is logged in. The three-line button opens the menu: a dropdown
// on the home from 431 to 999 px, a list under the header on phones and inner screens (shell.css
// decides by width and page). Who works in the store also gets the way to the panel.
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useId, useRef, useState } from 'react'
import type { AccountSummary } from '@/features/auth/domain/account'
import { loginHref } from '@/features/auth/domain/return-path'
import { DiscordIcon } from '@/lib/ui/icons'
import type { PanelLink } from '../domain/header'
import { AccountChip, AccountRows } from './AccountMenu'
import { BrandMark, CloseIcon, MenuIcon } from './icons'
import { SamePageLink } from './SamePageLink'
import { ThemeButton } from './ThemeButton'
import { ToSend } from './ToSend'
import { useDismiss } from './use-dismiss'

/** The three home sections of the nav: SamePageLink, so a second click on the same one still scrolls. */
const sections = [
  { href: '/#mais', label: 'Mais vendidos' },
  { href: '/#cats', label: 'Categorias' },
  { href: '/#como', label: 'Como funciona' },
] as const

type LoginLinkProps = { className: string; onClick?: () => void }

/** "Entrar com Discord", to the login page and back to this one with its filters (the address's query). */
function LoginLinkWithQuery({ className, onClick }: LoginLinkProps) {
  const path = usePathname()
  const params = useSearchParams()
  const back =
    path === '/entrar'
      ? (params.get('voltar') ?? '/')
      : params.size > 0
        ? `${path}?${params}`
        : path
  return <LoginLinkTo href={loginHref(back)} className={className} onClick={onClick} />
}

function LoginLinkTo({
  href,
  className,
  onClick,
}: LoginLinkProps & { href: ReturnType<typeof loginHref> }) {
  return (
    <Link href={href} className={className} onClick={onClick}>
      <DiscordIcon />
      Entrar com Discord
    </Link>
  )
}

/**
 * The login link. A kept page (src/lib/store-cache.ts) is drawn without an address's query, so there it
 * starts back to the path only, and the browser adds the query right away; a live page draws it whole.
 */
function LoginLink(props: LoginLinkProps) {
  const path = usePathname()
  return (
    <Suspense fallback={<LoginLinkTo href={loginHref(path)} {...props} />}>
      <LoginLinkWithQuery {...props} />
    </Suspense>
  )
}

/** "Painel" with its number, in the header, in the account's menu and in the phone's menu. */
function ToPanel({
  panel,
  className,
  onClick,
}: {
  panel: PanelLink
  className?: string
  onClick?: () => void
}) {
  return (
    <Link href="/painel" className={`pn-to-panel ${className ?? ''}`.trim()} onClick={onClick}>
      Painel
      <ToSend count={panel.toSend} />
    </Link>
  )
}

/**
 * The header of every page of the store. `account` is who is logged in, null for a visitor; `panel` is null
 * for who only buys. `asking`: a kept page still waits for /api/account, so the account's place stays empty
 * (the size of "Entrar com Discord") instead of showing a visitor's header to who is logged in.
 */
export function SiteHeader({
  account,
  panel,
  asking = false,
}: {
  account: AccountSummary | null
  panel: PanelLink | null
  asking?: boolean
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const headerRef = useRef<HTMLElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, headerRef, buttonRef)
  const onPurchases = usePathname() === '/minhas-compras' ? 'page' : undefined
  const buys = panel === null || panel.buysToo

  return (
    <header className="it-hd" ref={headerRef}>
      <div className="it-hd-in">
        <SamePageLink href="/" className="it-brand">
          <BrandMark />
          <span>Baú Estelar</span>
        </SamePageLink>
        <nav className="it-nav" aria-label="Menu principal">
          {sections.map((section) => (
            <SamePageLink key={section.href} href={section.href} className="lnk">
              {section.label}
            </SamePageLink>
          ))}
        </nav>
        <span className="it-sp" />
        <ThemeButton />
        {buys ? (
          <Link href="/minhas-compras" className="lnk it-hd-wide" aria-current={onPurchases}>
            Minhas compras
          </Link>
        ) : (
          <ToPanel panel={panel} className="lnk it-hd-wide" />
        )}
        {asking ? (
          <span className="btn btn-light it-hd-wide it-hd-asking" aria-hidden="true">
            <DiscordIcon />
            Entrar com Discord
          </span>
        ) : account ? (
          <AccountChip
            account={account}
            links={panel ? <ToPanel panel={panel} /> : null}
            onOpen={close}
          />
        ) : (
          <LoginLink className="btn btn-light it-hd-wide" />
        )}
        <button
          ref={buttonRef}
          type="button"
          className="btn it-menu"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? 'Fechar o menu' : 'Abrir o menu'}
          title="Menu"
        >
          <MenuIcon className="ic-open" />
          <CloseIcon className="ic-close" />
        </button>
      </div>
      <nav id={menuId} className="it-mnav" aria-label="Menu" hidden={!open}>
        {sections.map((section) => (
          <SamePageLink key={section.href} href={section.href} onClick={close}>
            {section.label}
          </SamePageLink>
        ))}
        {panel ? <ToPanel panel={panel} className="it-mx" onClick={close} /> : null}
        {buys ? (
          <Link href="/minhas-compras" className="it-mx" aria-current={onPurchases} onClick={close}>
            Minhas compras
          </Link>
        ) : null}
        {asking ? null : account ? (
          <AccountRows account={account} />
        ) : (
          <LoginLink className="btn btn-light it-mx" onClick={close} />
        )}
      </nav>
    </header>
  )
}
