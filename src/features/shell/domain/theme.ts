// Light and dark theme (design system, "Temas"): the site opens light and the sun/moon button of
// the header switches `data-theme` on <html>. The choice is kept in localStorage and applied by a
// tiny inline script before the first paint, so a dark visitor never sees a light flash
// (node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md, "Themes").

/** The two themes of the design system; light is the default. */
export type Theme = 'light' | 'dark'

/** localStorage key that remembers the visitor's choice. */
export const THEME_STORAGE_KEY = 'theme'

/** The stored value as a theme: only "dark" is dark, anything else (or nothing) is light. */
export function parseTheme(value: string | null | undefined): Theme {
  return value === 'dark' ? 'dark' : 'light'
}

/** The theme the button switches to. */
export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark'
}

/** The button's accessible name and tooltip, as in the artboards. */
export function themeLabel(current: Theme): string {
  return current === 'dark' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'
}

/**
 * Inline script for <head>: sets `data-theme="dark"` when the visitor chose dark. It writes only
 * the fixed value "dark" (never the stored text) and swallows a blocked localStorage (private
 * windows, strict privacy settings), so the page then simply opens light. ThemeButton does the
 * same for the documents that React draws in the browser (404 and error pages).
 */
export const themeBootScript = `try{if(localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}`
