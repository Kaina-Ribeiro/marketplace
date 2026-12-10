'use client'
// The header of a kept page (src/lib/store-cache.ts): the page is the same for everyone, so who is logged in
// comes from GET /api/account once the page is in the browser. Until then the account's place stays empty
// (SiteHeader's `asking`). The last answer stays in memory for the next kept page of this visit, which shows it
// at once and asks again; "Sair" (ACCOUNT_CHANGED) asks again too.
import { useEffect, useState } from 'react'
import { ACCOUNT_CHANGED, type HeaderState } from '../domain/header'
import { SiteHeader } from './SiteHeader'

/** The last answer of /api/account in this tab, for the next kept page. */
let lastKnown: HeaderState | null = null

async function askAccount(): Promise<HeaderState | null> {
  try {
    const answer = await fetch('/api/account', { cache: 'no-store' })
    return answer.ok ? ((await answer.json()) as HeaderState) : null
  } catch {
    // Offline or the server busy: the header stays as it is.
    return null
  }
}

/** SiteHeader with who is logged in, asked from the browser. */
export function StoreHeader() {
  const [state, setState] = useState<HeaderState | null>(lastKnown)

  useEffect(() => {
    let mounted = true
    const ask = () =>
      void askAccount().then((answer) => {
        if (!mounted || !answer) return
        lastKnown = answer
        setState(answer)
      })
    ask()
    window.addEventListener(ACCOUNT_CHANGED, ask)
    return () => {
      mounted = false
      window.removeEventListener(ACCOUNT_CHANGED, ask)
    }
  }, [])

  return (
    <SiteHeader account={state?.account ?? null} panel={state?.panel ?? null} asking={!state} />
  )
}
