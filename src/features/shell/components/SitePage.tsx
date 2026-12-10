'use client'
// Page wrapper: marks whether the current page is the home, because the header and footer of the
// home follow Main.dc.html (menu below 1000 px) and every other page follows the inner artboards
// (menu below 1100 px). shell.css reads the `data-page` attribute.
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/** Wraps header, page and footer; `data-page` is "home" on `/` and "inner" elsewhere. */
export function SitePage({ children }: { children: ReactNode }) {
  const page = usePathname() === '/' ? 'home' : 'inner'
  return (
    <div className="site" data-page={page}>
      {children}
    </div>
  )
}
