// The inline SVG icons of the header and footer, copied from the artboards (Main.dc.html,
// HomeCelular.dc.html). Inline SVG needs no image request, so the CSP stays untouched.

/** The store mark: the orange tile with a four-point star over the lid of a chest (header and footer). */
export function BrandMark() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="0" y="0" width="40" height="40" rx="11" fill="#FF8A3D" />
      <path
        d="M20 6.5L22.6 14.4L30.5 17L22.6 19.6L20 27.5L17.4 19.6L9.5 17L17.4 14.4Z"
        fill="#1C1A48"
      />
      <path d="M9 31.5H31" stroke="#1C1A48" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="30.5" cy="8.5" r="1.8" fill="#1C1A48" />
    </svg>
  )
}

/** Moon: shown in the light theme (the button switches to dark). */
export function MoonIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Sun: shown in the dark theme (the button switches to light). */
export function SunIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Three lines: opens the menu. */
export function MenuIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** A cross: closes the menu (phone and inner screens). */
export function CloseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
