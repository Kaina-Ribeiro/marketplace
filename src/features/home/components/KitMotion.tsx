'use client'
// Motion of the kit window's price, as the script of Main.dc.html runs it (the scene itself plays
// in lib/ui/KitStage):
// - Savings: "Você economiza R$ 20,01" counts up from R$ 0,00 in 1.4 s when half of it shows.
// With "reduce motion" on, or without IntersectionObserver, it shows its final state at once.
import { useEffect, useRef, useState } from 'react'
import { savingsAt } from '../domain/showcase'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** "Você economiza …", counting up once when it comes into view. */
export function Savings({ cents }: { cents: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  // The server renders the final amount, so the text is right without JavaScript.
  const [progress, setProgress] = useState(1)
  useEffect(() => {
    const element = ref.current
    if (!element || reducedMotion() || !('IntersectionObserver' in window)) return
    let frame = 0
    // Starts from zero only if it is not on screen yet; otherwise the visitor already read it.
    const startsVisible = element.getBoundingClientRect().top < window.innerHeight
    if (startsVisible) return
    setProgress(0)
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        const start = performance.now()
        const step = (now: number) => {
          const p = Math.min(1, (now - start) / 1400)
          setProgress(p)
          if (p < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
      },
      { threshold: 0.5 },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return <span ref={ref}>Você economiza {savingsAt(cents, progress)}</span>
}
