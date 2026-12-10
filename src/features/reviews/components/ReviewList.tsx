'use client'
// The list of reviews: the first 3, as in the artboard, and a button for the others.
import { useEffect, useRef, useState, type ReactNode } from 'react'

const FIRST = 3

/** `entries` is each review as the server drew it. */
export function ReviewList({ entries }: { entries: ReactNode[] }) {
  const [open, setOpen] = useState(false)
  const next = useRef<HTMLLIElement>(null)
  // The button goes away: whoever uses the keyboard goes on from the first one it brought.
  useEffect(() => {
    if (open) next.current?.focus()
  }, [open])
  const shown = open ? entries : entries.slice(0, FIRST)
  return (
    <>
      <ul className="it-rlist">
        {shown.map((entry, index) => (
          <li
            key={index}
            className="it-rev"
            ref={index === FIRST ? next : undefined}
            tabIndex={index === FIRST ? -1 : undefined}
          >
            {entry}
          </li>
        ))}
      </ul>
      {shown.length < entries.length ? (
        <button type="button" className="it-rmore" onClick={() => setOpen(true)}>
          Ver mais avaliações
        </button>
      ) : null}
    </>
  )
}
