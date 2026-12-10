// Test helpers for the orders: a buyer, and an order of an item already in any state, with the
// dates that state requires. Integration tests only.
import { db } from '@/db/client'
import { orders, users, type items } from '@/db/schema'
import type { OrderStatus } from '@/features/orders/domain/order-status'

/** Everything an order is inserted with. */
export type NewOrder = typeof orders.$inferInsert

let counter = 0

/** Inserts a person who buys and returns them. */
export async function createBuyer(name = 'Rafa_OB') {
  counter += 1
  const [row] = await db
    .insert(users)
    .values({ name, email: `buyer-${counter}@marketplace.test` })
    .returning()
  return row!
}

/** The payment and the dates an order has once it reached `status`. */
function historyOf(status: OrderStatus): Partial<NewOrder> {
  const at = (hour: number) => new Date(Date.UTC(2026, 11, 1, hour))
  if (status === 'awaiting_payment' || status === 'expired') return {}
  return {
    paidAt: at(12),
    shippedAt: status === 'shipped' || status === 'delivered' ? at(13) : null,
    deliveredAt: status === 'delivered' ? at(14) : null,
  }
}

/** The values of a valid order of one unit of `item`, in `status`. */
export function orderOf(
  buyerId: string,
  item: typeof items.$inferSelect,
  values: Partial<NewOrder> = {},
): NewOrder {
  counter += 1
  const status = values.status ?? 'awaiting_payment'
  const itemPriceCents = values.itemPriceCents ?? item.priceCents
  return {
    buyerId,
    sellerId: item.sellerId,
    gameServerId: item.gameServerId,
    itemId: item.id,
    itemName: item.name,
    itemPriceCents,
    itemImageKey: item.imageKey,
    stockItemIds: [item.id],
    quantity: 1,
    totalCents: itemPriceCents * (values.quantity ?? 1),
    nick: 'Rafa_OB',
    level20ConfirmedAt: new Date(),
    termsVersion: 1,
    termsAcceptedAt: new Date(),
    provider: 'test',
    providerPaymentId: `payment-${counter}`,
    expiresAt: new Date(Date.now() + 15 * 60_000),
    ...historyOf(status),
    ...values,
  }
}

/** Inserts `orderOf(…)` and returns the row. */
export async function createOrder(...args: Parameters<typeof orderOf>) {
  const [row] = await db
    .insert(orders)
    .values(orderOf(...args))
    .returning()
  return row!
}
