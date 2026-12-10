// The line icons of the panel, with the paths of the panel prototype (P). One per line, by name.
const PATHS = {
  back: 'M15 6l-6 6l6 6',
  bag: 'M5 8.5h14l1 11.5H4zM8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
  down: 'M6 9l6 6l6-6',
  eye: 'M2.5 12s3.5 6.5 9.5 6.5s9.5-6.5 9.5-6.5s-3.5-6.5-9.5-6.5S2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6z',
  forward: 'M9 6l6 6l-6 6',
  hidden:
    'M4 4l16 16M9.9 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.8 3.6M6.4 7.4A16.5 16.5 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4-.9M10 10a3 3 0 0 0 4 4',
  mail: 'M5.5 5.5h13A2.5 2.5 0 0 1 21 8v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16V8a2.5 2.5 0 0 1 2.5-2.5zM4 7.5l8 5.5l8-5.5',
  minus: 'M6 12h12',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  photo: 'M4 6h16v13H4zM4 16l5-5l4 4l3-3l4 4M15.5 9.5h.01',
  plus: 'M6 12h12M12 6v12',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-4-4',
  store: 'M4 10v9.5h16V10M3 8l2-4h14l2 4a3 3 0 0 1-6 0a3 3 0 0 1-6 0a3 3 0 0 1-6 0zM10 19.5v-5h4v5',
  up: 'M6 15l6-6l6 6',
  x: 'M6 6l12 12M18 6L6 18',
} as const

/** The name of an icon of the panel. */
export type PanelIconName = keyof typeof PATHS

/** One icon in the text's colour; `width` is how thick its line is. */
export function PanelIcon({
  name,
  size = 20,
  width = 1.9,
}: {
  name: PanelIconName
  size?: number
  width?: number
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={PATHS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
