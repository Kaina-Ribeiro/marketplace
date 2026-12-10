'use client'
// The logged-in person in the header (Checkout.dc.html): the chip of wide screens and the row of
// the phone menu. The artboards draw no way out, so the chip opens a small menu with "Sair" and the
// phone menu gets one more row [proposal].
import { useCallback, useId, useRef, useState, type ReactNode } from 'react'
import type { AccountSummary } from '@/features/auth/domain/account'
import { logOut } from '@/features/auth/server/actions'
import { ACCOUNT_CHANGED } from '../domain/header'
import { useDismiss } from './use-dismiss'

/** Logs out, then tells a kept page's header (StoreHeader.tsx), which the page's refresh does not draw again. */
async function logOutHere() {
  await logOut()
  window.dispatchEvent(new Event(ACCOUNT_CHANGED))
}

function LogOutButton() {
  return (
    <form action={logOutHere}>
      <button type="submit" className="fl-out">
        Sair
      </button>
    </form>
  )
}

/** The round mark with the first letter of the name. */
function Avatar({ initial }: { initial: string }) {
  return (
    <span className="fl-acc-av" aria-hidden="true">
      {initial}
    </span>
  )
}

/**
 * The chip with the person's name; a click opens the menu, with `links` and "Sair", and calls `onOpen`, which
 * closes the header's other menu (both show on the home from 768 to 999 px). `wideOnly`: a narrow header has
 * AccountRows in its place.
 */
export function AccountChip({
  account,
  links,
  wideOnly = true,
  onOpen,
}: {
  account: AccountSummary
  /** More rows over "Sair"; a click on one closes the menu. */
  links?: ReactNode
  wideOnly?: boolean
  onOpen?: () => void
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, boxRef, buttonRef)
  return (
    <div className={wideOnly ? 'fl-acc-box it-hd-wide' : 'fl-acc-box'} ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        className="fl-acc"
        onClick={() => {
          setOpen(!open)
          onOpen?.()
        }}
        aria-expanded={open}
        aria-controls={menuId}
      >
        <Avatar initial={account.initial} />
        <span className="fl-acc-n">{account.name}</span>
        <span className="sr-only">, sua conta</span>
      </button>
      <div
        id={menuId}
        className="fl-acc-drop"
        hidden={!open}
        onClick={(event) => {
          if ((event.target as Element).closest('a')) close()
        }}
      >
        {links}
        <LogOutButton />
      </div>
    </div>
  )
}

/** The last rows of the phone menu: who is logged in, and "Sair". */
export function AccountRows({ account }: { account: AccountSummary }) {
  return (
    <div className="it-mx">
      <a className="fl-acc-m">
        <Avatar initial={account.initial} />
        <span className="fl-acc-n">{account.name}</span>
        <small>{account.source}</small>
      </a>
      <LogOutButton />
    </div>
  )
}
