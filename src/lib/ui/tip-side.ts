// Side of an item card's attributes window (class `itip`), as the artboards' script decides it.
import type { SyntheticEvent } from 'react'

/** The window's width plus its gap (showcase.css), to know when it would leave the grid. */
const TIP_REACH = 246

/**
 * For the grid's `onMouseOver` and `onFocus`: the window opens to the right of the card, and to
 * the left (`tip-l`) when it would pass the grid's right edge.
 */
export function placeTip(event: SyntheticEvent<HTMLElement>) {
  const card = (event.target as HTMLElement).closest<HTMLElement>('.icard')
  if (!card) return
  const edge = event.currentTarget.getBoundingClientRect().right + 8
  card.classList.toggle('tip-l', card.getBoundingClientRect().right + TIP_REACH > edge)
}
