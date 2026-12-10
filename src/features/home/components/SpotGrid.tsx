'use client'
// The cards of "Por que comprar aqui" light up under the mouse: the pointer position goes into
// the card's --mx/--my variables, which the `s-spot` gradient reads (motion.css).
import type { MouseEvent, ReactNode } from 'react'

function follow(event: MouseEvent<HTMLDivElement>) {
  const card = (event.target as HTMLElement).closest<HTMLElement>('.s-spot')
  if (!card) return
  const box = card.getBoundingClientRect()
  card.style.setProperty('--mx', `${event.clientX - box.left}px`)
  card.style.setProperty('--my', `${event.clientY - box.top}px`)
}

/** A grid whose `.s-spot` children follow the mouse. */
export function SpotGrid({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={className} onMouseMove={follow}>
      {children}
    </div>
  )
}
