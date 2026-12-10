'use client'
// "Mostrar mais …" after a list that grows in place: the address says how many pages are open.
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The link after a list of `count`. `href` is null when there is no more. The focus goes to the first thing it
 * brought: `rows` finds what takes it, one per line of the list.
 */
export function MoreLink({
  count,
  href,
  rows,
  children,
}: {
  count: number
  href: string | null
  rows: string
  children: ReactNode
}) {
  const before = useRef<number | null>(null)
  useEffect(() => {
    if (before.current === null || count <= before.current) return
    document.querySelectorAll<HTMLElement>(rows)[before.current]?.focus()
    before.current = null
  }, [count, rows])
  return href ? (
    <Link
      className="pn-btn2 pn-more"
      href={href as Route}
      replace
      scroll={false}
      prefetch={false}
      onClick={() => {
        before.current = count
      }}
    >
      {children}
    </Link>
  ) : null
}
