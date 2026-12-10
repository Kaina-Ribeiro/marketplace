// The line icons more than one feature draws, with the paths of the artboards.
const PATHS = {
  tag: 'M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8l-9 9zM8 8h.01',
  bolt: 'M13 3L5 13.5h6L10 21l8-10.5h-6z',
  key: 'M11.5 12.5l8-8M16.5 7.5l3 3M19.5 4.5l1.5 1.5M8 11a5 5 0 1 0 0 10a5 5 0 0 0 0-10z',
  bookmark: 'M7 3.5h10a1 1 0 0 1 1 1V21l-6-4l-6 4V4.5a1 1 0 0 1 1-1z',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0z',
  support: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
  gem: 'M7 4h10l4 5l-9 11L3 9zM3 9h18M10 4l-1.5 5L12 20l3.5-11L14 4',
  pearl: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8.5 9.5a4 4 0 0 1 3.5-3',
  outfit: 'M8 4l-5 3l2 4l2-1v10h10V10l2 1l2-4l-5-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z',
  hat: 'M3 17c3 1.5 15 1.5 18 0M6 16.5c0-5 2.5-9 6-9s6 4 6 9',
  sword: 'M14.5 3.5H20.5v6L10 20l-6-6zM6.5 13.5l4 4M3.5 20.5l3-3',
  bars: 'M4 20h4v-5H4zM10 20h4v-9h-4zM16 20h4V5h-4z',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4.5 20.5c1-3.6 4-5.5 7.5-5.5s6.5 1.9 7.5 5.5',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
} as const

/** The name of a line icon. */
export type LineIconName = keyof typeof PATHS

/** One line icon in the text's colour. */
export function LineIcon({ name, size = 20 }: { name: LineIconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={PATHS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
