// Unit tests of the order states: the diagram "Estados" of the product spec, arrow by arrow.
import { describe, expect, it } from 'vitest'
import { canMove, orderStatuses } from './order-status'

/** Every arrow. The last one is not drawn in the product spec: see the comment in order-status.ts. */
const arrows = [
  'awaiting_payment -> paid',
  'awaiting_payment -> expired',
  'paid -> shipped',
  'paid -> cancelled',
  'shipped -> delivered',
  'shipped -> cancelled',
  'expired -> paid',
  'expired -> paid_out_of_stock',
  'paid_out_of_stock -> cancelled',
]

describe('canMove', () => {
  it('allows exactly the arrows of the diagram, out of every pair of states', () => {
    const allowed = orderStatuses.flatMap((from) =>
      orderStatuses.filter((to) => canMove(from, to)).map((to) => `${from} -> ${to}`),
    )
    expect(allowed.toSorted()).toEqual(arrows.toSorted())
  })
})
