'use client'
// Put inside a scene that never stops moving: while the scene is out of the screen it has the class `is-off`,
// and its CSS pauses it.
import { useEffect, useRef } from 'react'

export function PauseOffScreen() {
  const mark = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const scene = mark.current!.parentElement!
    const observer = new IntersectionObserver(([entry]) =>
      scene.classList.toggle('is-off', !entry!.isIntersecting),
    )
    observer.observe(scene)
    return () => observer.disconnect()
  }, [])
  return <span ref={mark} hidden />
}
