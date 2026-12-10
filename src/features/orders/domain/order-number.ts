// The number of an order in an address: /pedido/1187, /api/orders/1187/messages.

/** The order's number, or null for anything that cannot be one. */
export function parseOrderNumber(value: string): number | null {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null
}
