'use client'
// Whether the screen is the one column of the panel (panel-items.css): there the open item is a sheet over the
// page, and not the parchment beside the bag.
import { useSyncExternalStore } from 'react'

const QUERY = '(max-width: 899px)'

function subscribe(changed: () => void) {
  const media = matchMedia(QUERY)
  media.addEventListener('change', changed)
  return () => media.removeEventListener('change', changed)
}

/** False on the server: the page is drawn for the computer, and the CSS does the rest until React is there. */
export const useNarrow = () =>
  useSyncExternalStore(
    subscribe,
    () => matchMedia(QUERY).matches,
    () => false,
  )
