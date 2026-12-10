import 'server-only'

// The only way an order changes state. Whoever calls it checks first who is asking
// (src/features/auth/domain/access.ts).
import { and, eq, sql, type SQL } from 'drizzle-orm'
import { db, type Transaction } from '@/db/client'
import { orders } from '@/db/schema'
import { stepTexts } from '../domain/messages'
import { canMove, type OrderStatus } from '../domain/order-status'
import { appendMessage } from './messages'

/** A whole row of `orders`. Never send it to the browser: select the columns a page needs. */
export type Order = typeof orders.$inferSelect

/**
 * What may be written together with a move: the payment and the dates. Who bought what, for how much
 * and from which stock is fixed when the order is created.
 */
export type OrderChanges = Partial<
  Pick<
    Order,
    | 'provider'
    | 'providerPaymentId'
    | 'qrCode'
    | 'copyPasteCode'
    | 'paidAt'
    | 'shippedAt'
    | 'deliveredAt'
  >
>

/**
 * The date each move writes, unless the caller gives a better one (when the Pix was paid). By default
 * the database's clock, `now()` of the transaction, which the expiry reads too: one clock for every date
 * of an order.
 */
function stepDates(to: OrderStatus, extra: OrderChanges): Record<string, Date | SQL> {
  const now = sql`now()`
  if (to === 'paid' || to === 'paid_out_of_stock') return { paidAt: extra.paidAt ?? now }
  if (to === 'shipped') return { shippedAt: extra.shippedAt ?? now }
  if (to === 'delivered') return { deliveredAt: extra.deliveredAt ?? now }
  return {}
}

/**
 * Moves the order from one state to another, with its date, the `extra` columns and the step's line in
 * the order's chat: all of it or nothing. Returns whether this call moved it: `false` (and nothing
 * written) when the diagram has no such move, when the order is no longer in `from`, or when it does not
 * exist. Two calls at the same time never both get `true`: Postgres makes the second wait for the row and
 * look at the state again. So whatever must happen once (give the stock back, tell the seller) happens
 * only after a `true`.
 *
 * When stock changes with the state, give the transaction both run in: one never stays without the
 * other.
 *
 * `stepText` replaces the step's usual line (`stepTexts`).
 *
 * Throws when the new row breaks a rule of the table, such as a payment that is already on another
 * order.
 */
export async function transitionOrder(
  orderId: number,
  from: OrderStatus,
  to: OrderStatus,
  extra: OrderChanges = {},
  tx?: Transaction,
  stepText?: string,
): Promise<boolean> {
  // Nothing moves to `awaiting_payment`: an order begins there.
  if (!canMove(from, to) || to === 'awaiting_payment') return false
  if (!tx) return db.transaction((own) => transitionOrder(orderId, from, to, extra, own, stepText))
  const moved = await tx
    .update(orders)
    .set({ ...extra, ...stepDates(to, extra), status: to })
    .where(and(eq(orders.id, orderId), eq(orders.status, from)))
    .returning({ id: orders.id })
  if (moved.length === 0) return false
  await appendMessage(tx, orderId, { author: 'system', text: stepText ?? stepTexts[to] })
  return true
}
