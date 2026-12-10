'use client'
// The search of a list that is longer than the screen, on the server: it looks at everything, not only at what is
// on the screen. The address has it in `busca`.
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useTypedEarly } from '../use-typed-early'
import { PanelIcon } from './PanelIcon'

/** Long enough to type the next letter. */
const WAIT_MS = 300

/** The field. `search` is what the list on the screen was looked for with; `path`, the address without it. */
export function PanelSearch({
  search,
  path,
  label,
  placeholder,
  maxLength,
}: {
  search: string
  path: string
  label: string
  placeholder: string
  maxLength: number
}) {
  const router = useRouter()
  const [typed, setTyped] = useState(search)
  const text = typed.trim()
  const box = useRef<HTMLDivElement>(null)
  useTypedEarly(box)

  useEffect(() => {
    if (text === search) return
    const timer = setTimeout(() => {
      const query = new URLSearchParams(text === '' ? {} : { busca: text }).toString()
      const join = path.includes('?') ? '&' : '?'
      router.replace((query ? `${path}${join}${query}` : path) as Route, { scroll: false })
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text, search, path, router])

  return (
    <div ref={box} className="pn-search">
      <PanelIcon name="search" size={18} width={2.2} />
      <input
        className="pn-in"
        type="search"
        enterKeyHint="search"
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={maxLength}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        // The list is already on its way: on a phone, Enter takes the keyboard from over it.
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          if (matchMedia('(pointer: coarse)').matches) event.currentTarget.blur()
        }}
      />
    </div>
  )
}
