'use client'
import { useEffect, type RefObject } from 'react'

/** A screen that loses this much height at once has a keyboard on it, not only the browser's bars. */
const KEYBOARD = 120

/**
 * The phone's keyboard: the browser brings the text field into view, but may leave its frame and the button
 * behind the keyboard. The whole form goes right above it.
 */
export function useAboveKeyboard(form: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const screen = window.visualViewport
    if (!screen) return
    let height = screen.height
    function onResize() {
      const lost = height - screen!.height
      height = screen!.height
      const box = form.current
      if (lost < KEYBOARD || !box?.contains(document.activeElement)) return
      const hidden = box.getBoundingClientRect().bottom - (screen!.offsetTop + screen!.height)
      if (hidden > 0) window.scrollBy(0, hidden)
    }
    screen.addEventListener('resize', onResize)
    return () => screen.removeEventListener('resize', onResize)
  }, [form])
}
