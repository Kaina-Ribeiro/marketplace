'use client'
// The category filter the kit window's categories and the showcase share (Main.dc.html script):
// clicking a category filters the showcase on the same page, clicking it again shows everything,
// and the page scrolls down to the showcase when it is far below (under 60% of the window).
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { ALL, nextFilter } from '../domain/showcase'

type FilterState = {
  filter: string
  showAll: boolean
  /** A category button was clicked: toggle it and bring the showcase into view. */
  pickCategory: (slug: string) => void
  /** The pill's X or "Ver todos os itens" of the empty state. */
  clearFilter: () => void
  /** "Ver todos os N itens". */
  revealAll: () => void
}

const FilterContext = createContext<FilterState | null>(null)

/** The id of the showcase section, also its anchor (#vitrine). */
export const SHOWCASE_ID = 'vitrine'

function scrollToShowcase() {
  const showcase = document.getElementById(SHOWCASE_ID)
  if (!showcase) return
  const top = showcase.getBoundingClientRect().top
  if (top <= window.innerHeight * 0.6) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollBy({ top: top - 96, behavior: reduce ? 'auto' : 'smooth' })
}

/** Holds the filter for everything inside it. */
export function ShowcaseFilterProvider({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState(ALL)
  const [showAll, setShowAll] = useState(false)

  const pickCategory = useCallback((slug: string) => {
    setFilter((current) => nextFilter(current, slug))
    // After React paints the filtered grid, so the distance is measured on the new layout.
    requestAnimationFrame(scrollToShowcase)
  }, [])
  const clearFilter = useCallback(() => setFilter(ALL), [])
  const revealAll = useCallback(() => setShowAll(true), [])

  const value = useMemo(
    () => ({ filter, showAll, pickCategory, clearFilter, revealAll }),
    [filter, showAll, pickCategory, clearFilter, revealAll],
  )
  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
}

/** The shared filter; only inside ShowcaseFilterProvider. */
export function useShowcaseFilter(): FilterState {
  const state = useContext(FilterContext)
  if (!state) throw new Error('useShowcaseFilter needs ShowcaseFilterProvider')
  return state
}
