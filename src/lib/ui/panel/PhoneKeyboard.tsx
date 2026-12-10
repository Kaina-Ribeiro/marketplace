'use client'
// Tells the CSS that the phone's keyboard is open and what is left of the screen: `is-typing` on <html>, and
// `--pn-kb` (the keyboard's height), `--pn-vh` and `--pn-vtop` (the height and the top of what is seen).
import { useEffect } from 'react'

/** A screen that lost this much has a keyboard on it, not only the browser's own bar. */
const KEYBOARD = 150

export function PhoneKeyboard() {
  useEffect(() => {
    const screen = window.visualViewport
    if (!screen) return
    const root = document.documentElement
    const names = ['--pn-kb', '--pn-vh', '--pn-vtop'] as const
    function clear() {
      root.classList.remove('is-typing')
      for (const name of names) root.style.removeProperty(name)
    }
    function measure() {
      const { height, offsetTop, scale } = screen!
      const lost = root.clientHeight - height
      // Pinched, it is also smaller, and there is no keyboard.
      if (scale !== 1 || lost <= KEYBOARD) return clear()
      root.classList.add('is-typing')
      root.style.setProperty('--pn-kb', `${Math.max(0, lost - offsetTop)}px`)
      root.style.setProperty('--pn-vh', `${height}px`)
      root.style.setProperty('--pn-vtop', `${offsetTop}px`)
    }
    screen.addEventListener('resize', measure)
    screen.addEventListener('scroll', measure)
    return () => {
      screen.removeEventListener('resize', measure)
      screen.removeEventListener('scroll', measure)
      clear()
    }
  }, [])
  return null
}
