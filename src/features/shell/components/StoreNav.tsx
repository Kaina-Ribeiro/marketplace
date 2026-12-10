'use client'
// The menu of "Loja": beside the page on a computer, over it on a smaller screen (panel-store.css).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { storePages } from '../domain/panel-sections'

export function StoreNav() {
  const path = usePathname()
  return (
    <nav className="pn-side" aria-label="Loja">
      {storePages.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={href === path ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
