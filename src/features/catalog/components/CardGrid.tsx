'use client'
// The grid of item cards (class `vgrid`). Client only because the attributes window picks its side
// when a card gets the mouse or the keyboard focus.
import type { ReactNode } from 'react'
import { placeTip } from '@/lib/ui/tip-side'

/** Wraps ItemCards; `className` gives the page's columns. */
export function CardGrid({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`vgrid ${className}`} onMouseOver={placeTip} onFocus={placeTip}>
      {children}
    </div>
  )
}
