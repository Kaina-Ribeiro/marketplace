'use client'
// The sun/moon button of the header. It flips `data-theme` on <html> and remembers the choice;
// the inline boot script (domain/theme.ts) applies it again on the next visit before the first
// paint. Both icons are drawn and shell.css shows the one for the current theme, so the icon is
// right even before React hydrates; the label follows once React reads the attribute.
//
// A page that fails or calls notFound() arrives as an empty document that React draws in the
// browser, <html> included, and a script drawn by React does not run: there the button applies
// the saved theme itself, before the paint.
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { THEME_STORAGE_KEY, otherTheme, parseTheme, themeLabel, type Theme } from '../domain/theme'
import { MoonIcon, SunIcon } from './icons'

/** Re-renders when anything (this button, another tab's script) changes `data-theme`. */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

function currentTheme(): Theme {
  return parseTheme(document.documentElement.getAttribute('data-theme'))
}

/** The server always renders the default theme. */
function serverTheme(): Theme {
  return 'light'
}

/** Switches between the light and dark themes. */
export function ThemeButton() {
  const theme = useSyncExternalStore(subscribe, currentTheme, serverTheme)
  const label = themeLabel(theme)

  useLayoutEffect(() => {
    try {
      const saved = parseTheme(localStorage.getItem(THEME_STORAGE_KEY))
      document.documentElement.setAttribute('data-theme', saved)
    } catch {
      // Storage blocked: the page stays in the theme it opened with.
    }
  }, [])

  function toggle() {
    const next = otherTheme(theme)
    document.documentElement.setAttribute('data-theme', next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Storage blocked (private window): the theme still changes for this visit.
    }
  }

  return (
    <button
      type="button"
      className="btn btn-theme it-thm"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      <MoonIcon className="ic-moon" />
      <SunIcon className="ic-sun" />
    </button>
  )
}
