'use client'
// Plays the approved kit animation (kit.css, never change it) as the artboards' script does: it
// starts when a third of the scene is on screen (`pre` → `is-in`) and pauses when it leaves
// (`is-off`). With "reduce motion" on, or without IntersectionObserver, the final state shows at
// once. Used by the home's kit window and the kit page.
import { useEffect, useRef, type ReactNode } from 'react'

/** The kit scene; adds the animation classes to its own element. */
export function KitStage({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = ref.current
    if (
      !element ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window)
    )
      return
    const classes = element.classList
    classes.add('pre')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        if (entry.isIntersecting) {
          classes.remove('pre', 'is-off')
          classes.add('is-in')
        } else if (classes.contains('is-in')) {
          classes.add('is-off')
        }
      },
      { threshold: 0.35 },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
