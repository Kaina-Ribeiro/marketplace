// The states of an order and the moves between them: the diagram "Estados" of the product spec.

/** Every state, in the order of the diagram. The same list as the `order_status` type in Postgres. */
export const orderStatuses = [
  'awaiting_payment',
  'paid',
  'paid_out_of_stock',
  'shipped',
  'delivered',
  'expired',
  'cancelled',
] as const

export type OrderStatus = (typeof orderStatuses)[number]

/**
 * Where an order can go from each state.
 * - `expired` goes on when the Pix is paid late: `paid` if there is still stock, else
 *   `paid_out_of_stock`.
 * - `paid_out_of_stock` to `cancelled` is not drawn in the product spec: it is how the owner closes the order
 *   after the refund that the product spec asks for.
 */
const moves: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_payment: ['paid', 'expired'],
  paid: ['shipped', 'cancelled'],
  paid_out_of_stock: ['cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  expired: ['paid', 'paid_out_of_stock'],
  cancelled: [],
}

/** Whether the diagram has an arrow from one state to the other. Who may ask: auth/domain/access. */
export function canMove(from: OrderStatus, to: OrderStatus): boolean {
  return moves[from].includes(to)
}
