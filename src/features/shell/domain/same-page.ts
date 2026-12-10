// A link to the address already in the bar: Next.js navigates only when the address changes (a new
// section scrolls, the same one does nothing), so a second click on "Mais vendidos" stayed put. The
// browser's own link scrolls every time; SamePageLink does the same with this answer.

/** Where the page goes: a section (an element's id) or its top. */
export type SamePageTarget = { to: 'section'; id: string } | { to: 'top' }

/**
 * Where a click on `href` takes the page at `here` (both whole or relative addresses), when it is the
 * same address; null when the address changes, which Next.js handles.
 */
export function samePageTarget(href: string, here: string): SamePageTarget | null {
  const now = new URL(here)
  const to = new URL(href, now)
  const same =
    to.origin === now.origin &&
    to.pathname === now.pathname &&
    to.search === now.search &&
    to.hash === now.hash
  if (!same) return null
  if (to.hash === '') return { to: 'top' }
  return { to: 'section', id: decodeURIComponent(to.hash.slice(1)) }
}
