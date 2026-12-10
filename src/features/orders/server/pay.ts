import 'server-only'

// The payment of an order: the only place that moves one to `paid`, so the seller is always told, and
// told once. The Pix (task 3.4) calls it after it checked the payment with the provider.
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { orders } from '@/db/schema'
import { notifySeller } from '@/features/notifications/server/notify-seller'
import { transitionOrder, type OrderChanges } from './transition'
import { storeChanged } from '@/lib/store-cache'

/**
 * Marks an unpaid order as paid and tells the seller. Returns whether this call paid it: the same payment
 * seen twice, or an order that is not waiting for one (any more), changes nothing and tells nobody.
 *
 * It does not wait for the notice, which leaves after the commit: Discord never delays or undoes a payment.
 */
export async function payOrder(
  orderId: number,
  payment: Pick<OrderChanges, 'provider' | 'providerPaymentId' | 'paidAt'> = {},
): Promise<boolean> {
  const order = await db.transaction(async (tx) => {
    if (!(await transitionOrder(orderId, 'awaiting_payment', 'paid', payment, tx))) return null
    // Read with the row still locked by the move: the owner may have corrected the nick just before it.
    const [row] = await tx
      .select({
        number: orders.number,
        itemName: orders.itemName,
        quantity: orders.quantity,
        nick: orders.nick,
        itemImageKey: orders.itemImageKey,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
    return row!
  })
  if (!order) return false
  // The week's sales of the home and the item changed.
  storeChanged()
  void notifySeller(order)
  return true
}
