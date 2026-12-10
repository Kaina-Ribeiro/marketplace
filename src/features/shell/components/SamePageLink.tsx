'use client'
// A Link that still moves the page when it points at where it already is: the section in the bar
// (the header's "Mais vendidos" clicked again) or the top (the brand on the home, scrolled down).
// Any other address is a plain Next.js navigation.
import type { Route } from 'next'
import Link from 'next/link'
import type { ComponentProps, MouseEvent } from 'react'
import { samePageTarget } from '../domain/same-page'

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: Route }

/** The scroll the click makes, or null to let Next.js handle it. */
function scrollFor(event: MouseEvent<HTMLAnchorElement>, href: string) {
  const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
  if (event.defaultPrevented || event.button !== 0 || modified) return null
  const target = samePageTarget(href, window.location.href)
  if (target === null) return null
  // scrollIntoView() on <html> also scrolls sideways in Chrome and Firefox.
  if (target.to === 'top') return () => window.scrollTo({ top: 0 })
  const section = document.getElementById(target.id)
  return section && (() => section.scrollIntoView())
}

/** `<Link>` with a plain address as `href`; the click on the page already open scrolls like the first one. */
export function SamePageLink({ href, onClick, ...props }: Props) {
  return (
    <Link
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event)
        const scroll = scrollFor(event, href)
        if (scroll === null) return
        event.preventDefault()
        // On the next frame, after `onClick` closed the phone's menu: it sits above the page, and a
        // browser without scroll anchoring (Safari) would leave the section its height too low.
        requestAnimationFrame(scroll)
      }}
    />
  )
}
