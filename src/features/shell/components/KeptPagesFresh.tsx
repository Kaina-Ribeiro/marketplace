'use client'

// The browser's side of the kept pages (src/lib/store-cache.ts). Next.js keeps in the browser, for 5 minutes, a
// page of the store it prefetched or showed, and only an experimental option (`staleTimes`) changes that. So a
// visitor who stays on the home and then opens an item could see the item as it was minutes ago. On every move
// to a page of the store, this asks the server again for it (`router.refresh()`, which renews only the page
// shown) when the browser's copy may be older than the server's may be, or older than a change this tab made
// (src/lib/fresh-pages.ts). The server answers with its kept copy, so it costs it almost nothing.
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import { storeChangedHereAt } from '@/lib/fresh-pages'

/** When this tab last asked the server for each page, by address; before that, it holds none older than the tab. */
const askedAt = new Map<string, number>()

function Watch({ seconds }: { seconds: number }) {
  const router = useRouter()
  const pathname = usePathname()
  const query = useSearchParams().toString()
  useEffect(() => {
    const address = query ? `${pathname}?${query}` : pathname
    const since = Math.max(performance.timeOrigin, askedAt.get(address) ?? 0)
    const now = Date.now()
    if (now - since <= seconds * 1000 && since > storeChangedHereAt()) return
    askedAt.set(address, now)
    router.refresh()
  }, [router, pathname, query, seconds])
  return null
}

/** Put once on every kept page; `seconds` is STORE_REVALIDATE. */
export function KeptPagesFresh({ seconds }: { seconds: number }) {
  // useSearchParams() on a kept page needs a boundary, or the page would be drawn only in the browser.
  return (
    <Suspense fallback={null}>
      <Watch seconds={seconds} />
    </Suspense>
  )
}
