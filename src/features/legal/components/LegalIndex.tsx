'use client'
// "Nesta página": the list on the side of the text, and the box that opens below 900 px (both are in
// the artboards; legal.css shows one). Follows the script of Termos.dc.html: the list marks the section
// being read, and a click scrolls to the section, gives it the focus and closes the box.
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { CrumbArrow } from '@/lib/ui/icons'
import type { LegalSection } from '../domain/legal-text'

/** A heading at this distance from the top of the window, or above it, is being read. */
const READING_LINE = 168
/** While the page scrolls to a chosen section, the ones on the way are not marked. */
const SCROLL_TIME = 1200

/** Both lists; `sections` is never empty. */
export function LegalIndex({
  sections,
}: {
  sections: Pick<LegalSection, 'id' | 'number' | 'title'>[]
}) {
  const [current, setCurrent] = useState(sections[0]?.id)
  const heldUntil = useRef(0)
  const box = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    /** The frame that will measure, while one is waiting: a scroll measures once per frame (C04). */
    let frame = 0
    function markCurrent() {
      frame = 0
      const read = sections.filter(({ id }) => {
        const heading = document.getElementById(id)
        return heading !== null && heading.getBoundingClientRect().top <= READING_LINE
      })
      setCurrent((read.at(-1) ?? sections[0])?.id)
    }
    function onScroll(scroll: Event) {
      if (frame !== 0 || scroll.timeStamp < heldUntil.current) return
      frame = requestAnimationFrame(markCurrent)
    }
    markCurrent()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [sections])

  function goTo(event: MouseEvent, id: string) {
    const heading = document.getElementById(id)
    if (!heading || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (box.current) box.current.open = false
    heldUntil.current = event.timeStamp + SCROLL_TIME
    setCurrent(id)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    heading.scrollIntoView({ behavior: still ? 'auto' : 'smooth' })
    heading.focus({ preventScroll: true })
    // The same section again is not a new step back, as with the browser's own link.
    if (window.location.hash !== `#${id}`) window.history.pushState(null, '', `#${id}`)
  }

  const list = (
    <ol>
      {sections.map(({ id, number, title }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            aria-current={id === current ? 'true' : undefined}
            onClick={(event) => goTo(event, id)}
          >
            <span>{number}</span>
            {title}
          </a>
        </li>
      ))}
    </ol>
  )

  return (
    <>
      <aside className="fl-card lg-toc" aria-label="Nesta página">
        <h2>Nesta página</h2>
        {list}
      </aside>
      <details className="fl-card lg-tocm" ref={box}>
        <summary>
          <ListIcon />
          <span>Nesta página</span>
          <small>{sections.length === 1 ? '1 seção' : `${sections.length} seções`}</small>
          <i aria-hidden="true">
            <CrumbArrow />
          </i>
        </summary>
        {list}
      </details>
    </>
  )
}

function ListIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
