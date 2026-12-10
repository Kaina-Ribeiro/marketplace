import 'server-only'

// The delivery: the buyer's "Confirmar que recebi" and the automatic one. An order shipped some days ago (`settings.autoConfirmDays`) that
// nobody confirmed becomes `delivered`. Runs in the routine (./routine.ts), in several copies of the app
// at once and next to the buyer's own "Confirmar que recebi": transitionOrder lets only one deliver.
import { and, asc, eq, lte, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { orders, settings } from '@/db/schema'
import { AccessError, canMarkDelivered } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { autoDeliveredText } from '../domain/messages'
import { transitionOrder } from './transition'

/**
 * The person says the order arrived. Returns whether this call delivered it: an order that is not
 * `shipped` (any more) stays as it is. Throws AccessError for who may not say it.
 */
export async function deliverOrder(user: User | null, number: number): Promise<boolean> {
  if (!user) throw new AccessError(401)
  const [order] = await db
    .select({ id: orders.id, buyerId: orders.buyerId })
    .from(orders)
    .where(eq(orders.number, number))
  if (!order || !canMarkDelivered(user, order)) throw new AccessError(403)
  return transitionOrder(order.id, 'shipped', 'delivered')
}

/** Delivers the ones nobody confirmed in time and returns how many. One that fails is logged and tried again next time. */
export async function deliverShippedOrders(): Promise<number> {
  const waiting = await db
    .select({ id: orders.id, number: orders.number, days: settings.autoConfirmDays })
    .from(orders)
    .innerJoin(settings, eq(settings.id, 1))
    .where(
      and(
        eq(orders.status, 'shipped'),
        lte(orders.shippedAt, sql`now() - make_interval(days => ${settings.autoConfirmDays})`),
      ),
    )
    .orderBy(asc(orders.shippedAt))
  let delivered = 0
  for (const { id, number, days } of waiting) {
    try {
      const text = autoDeliveredText(days)
      if (await transitionOrder(id, 'shipped', 'delivered', {}, undefined, text)) delivered += 1
    } catch (error) {
      console.error(`[orders] order ${number} could not be delivered by itself:`, error)
    }
  }
  return delivered
}
