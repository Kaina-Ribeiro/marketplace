// The item slot (class `islot`): the framed square around an item picture, on every page.
import type { CSSProperties, ReactNode } from 'react'

/**
 * An item slot. `size` is the CSS class that gives width, height and corner radius (`s-card`,
 * `hm-s-top`, `at-slot`…). `tone` is the medal frame (gold, silver, bronze) or the item's own
 * bronze (`br`). Without a picture the well stays empty. The picture waits until it is near the screen; `first`
 * is the one that opens the page, downloaded right away and ahead of the others (`fetchPriority`, audit
 * 2026-12-09, C05). `alt` is empty where the name is written next to the picture.
 */
export function Slot({
  size,
  tone,
  src,
  alt = '',
  well,
  first = false,
  children,
}: {
  size: string
  tone?: 'mg' | 'ms' | 'mb' | 'br'
  src?: string | null
  alt?: string
  /** Paints the well itself (the kit pieces cut out of the kit picture). */
  well?: CSSProperties
  first?: boolean
  children?: ReactNode
}) {
  return (
    <span className={['islot', tone, size].filter(Boolean).join(' ')}>
      <span className="in" style={well}>
        {src ? (
          <img
            src={src}
            alt={alt}
            loading={first ? undefined : 'lazy'}
            fetchPriority={first ? 'high' : undefined}
          />
        ) : null}
        {children}
      </span>
    </span>
  )
}
