import 'server-only'

// What the seller and the owner do to an order from the panel. Each function checks who is asking with the
// order's row locked, so what it decides is about the order as it is then: two people, or two clicks, at
// the same moment go one after the other. The state changes only through transitionOrder.
import { and, eq, ne, sql } from 'drizzle-orm'
import { db, type Transaction } from '@/db/client'
import { lastNicks, orders, sellers } from '@/db/schema'
import { AccessError, canEditNick, canMarkShipped, isOwner } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { releaseStock } from '@/features/catalog/server/stock'
import type { NickFixed } from '@/features/notifications/domain/nick-fixed-notice'
import { notifyNickFixed } from '@/features/notifications/server/notify-seller'
import { nickFixedText, refundedText } from '../domain/messages'
import type { OrderStatus } from '../domain/order-status'
import { appendMessage } from './messages'
import { transitionOrder } from './transition'
import { afterStoreWrite } from '@/lib/store-cache'

/**
 * `done`: the order is as asked, by this call or by one before it (a double click). `refused`: it is in
 * another state, so nothing changed and the page has to be drawn again.
 */
export type OrderAnswer = 'done' | 'refused'

/** The states from which an order can be cancelled (domain/order-status.ts). */
export type CancellableStatus = 'paid' | 'shipped' | 'paid_out_of_stock'

async function lockedOrder(tx: Transaction, number: number) {
  const [order] = await tx
    .select({
      id: orders.id,
      buyerId: orders.buyerId,
      sellerUserId: sellers.userId,
      gameServerId: orders.gameServerId,
      itemId: orders.itemId,
      quantity: orders.quantity,
      stockItemIds: orders.stockItemIds,
      checkoutKey: orders.checkoutKey,
      nick: orders.nick,
      status: orders.status,
      refundedAt: orders.refundedAt,
    })
    .from(orders)
    .innerJoin(sellers, eq(sellers.id, orders.sellerId))
    .where(eq(orders.number, number))
    .for('no key update', { of: orders })
  return order
}

type LockedOrder = NonNullable<Awaited<ReturnType<typeof lockedOrder>>>

/** Runs `change` on the locked order. Throws AccessError when `may` refuses the person, or without order. */
async function changeOrder<Result = OrderAnswer>(
  user: User | null,
  number: number,
  may: (user: User, order: LockedOrder) => boolean,
  change: (tx: Transaction, order: LockedOrder, user: User) => Promise<Result>,
): Promise<Result> {
  if (!user) throw new AccessError(401)
  return db.transaction(async (tx) => {
    const order = await lockedOrder(tx, number)
    if (!order || !may(user, order)) throw new AccessError(403)
    return change(tx, order, user)
  })
}

/** Moves the order, or says `done` when it already is in one of the `already` states. */
async function move(
  tx: Transaction,
  order: LockedOrder,
  from: OrderStatus,
  to: OrderStatus,
  already: readonly OrderStatus[],
): Promise<OrderAnswer> {
  if (already.includes(order.status)) return 'done'
  return (await transitionOrder(order.id, from, to, {}, tx)) ? 'done' : 'refused'
}

/** "Marcar como enviado no correio do jogo": the seller of the order, or the owner. */
export function shipOrder(user: User | null, number: number): Promise<OrderAnswer> {
  return changeOrder(user, number, canMarkShipped, (tx, order) =>
    move(tx, order, 'paid', 'shipped', ['shipped', 'delivered']),
  )
}

/** "Marcar como entregue", the owner as support. The buyer's own button is deliverOrder. */
export function deliverAsSupport(user: User | null, number: number): Promise<OrderAnswer> {
  return changeOrder(user, number, isOwner, (tx, order) =>
    move(tx, order, 'shipped', 'delivered', ['delivered']),
  )
}

/** Writes that the owner gave the Pix back, with its line in the chat. The first one stays. */
async function recordRefund(tx: Transaction, order: LockedOrder, owner: User): Promise<void> {
  if (order.refundedAt) return
  await tx
    .update(orders)
    .set({ refundedAt: new Date(), refundedBy: owner.id })
    .where(eq(orders.id, order.id))
  await appendMessage(tx, order.id, { author: 'system', text: refundedText })
}

/**
 * The owner cancels an order that was paid. `from` is the state on the owner's screen: an order that was
 * shipped in the meantime is not cancelled as if it was still here. The stock goes back only from `paid`:
 * what was shipped is with the buyer, and a payment without stock never took any.
 *
 * `refunded`: the owner already gave the Pix back. Without it the refund stays due (refundOrder).
 */
export function cancelOrder(
  user: User | null,
  number: number,
  from: CancellableStatus,
  refunded: boolean,
): Promise<OrderAnswer> {
  // The stock may come back to the store's pages.
  return afterStoreWrite(
    changeOrder(user, number, isOwner, async (tx, order, owner) => {
      if (order.status !== 'cancelled') {
        if (!(await transitionOrder(order.id, from, 'cancelled', {}, tx))) return 'refused'
        if (from === 'paid') await releaseStock(tx, order.stockItemIds, order.quantity)
      }
      if (refunded) await recordRefund(tx, order, owner)
      return 'done'
    }),
  )
}

/**
 * "Já devolvi": the owner gave the Pix of a cancelled order back, by hand. An order paid without stock is
 * closed with it: there is nothing else to do about it.
 */
export function refundOrder(user: User | null, number: number): Promise<OrderAnswer> {
  return changeOrder(user, number, isOwner, async (tx, order, owner) => {
    if (order.status === 'paid_out_of_stock') {
      await transitionOrder(order.id, 'paid_out_of_stock', 'cancelled', {}, tx)
    } else if (order.status !== 'cancelled') return 'refused'
    await recordRefund(tx, order, owner)
    return 'done'
  })
}

/** What fixNick did, or what the seller has to be told about it. */
type NickAnswer = OrderAnswer | NickFixed

/**
 * The owner corrects the nick (already checked by checkNicks) of an order that was not sent yet (a product decision). The chat keeps both nicks, and the buyer's next purchase comes with the right one.
 *
 * When the order is already paid, the seller was told the wrong nick, so a second notice leaves after the
 * commit. Nobody waits for it, like the first one (./pay.ts).
 */
export async function fixNick(
  user: User | null,
  number: number,
  nick: string,
): Promise<OrderAnswer> {
  const result = await changeOrder<NickAnswer>(user, number, isOwner, async (tx, order, owner) => {
    if (!canEditNick(owner, order)) return 'refused'
    if (order.nick === nick) return 'done'
    // The buyer may have sent the same form twice, with the wrong nick and then with the right one. The
    // two orders have the same checkout key, which together with the nick is unique: this one needs another.
    const twins = await tx.$count(
      orders,
      and(
        eq(orders.buyerId, order.buyerId),
        eq(orders.checkoutKey, order.checkoutKey),
        eq(orders.itemId, order.itemId),
        eq(orders.quantity, order.quantity),
        eq(orders.nick, nick),
        ne(orders.id, order.id),
      ),
    )
    await tx
      .update(orders)
      .set({ nick, ...(twins > 0 && { checkoutKey: sql`gen_random_uuid()` }) })
      .where(eq(orders.id, order.id))
    await tx
      .update(lastNicks)
      .set({ nick })
      .where(
        and(
          eq(lastNicks.userId, order.buyerId),
          eq(lastNicks.gameServerId, order.gameServerId),
          eq(lastNicks.nick, order.nick),
        ),
      )
    await appendMessage(tx, order.id, { author: 'system', text: nickFixedText(order.nick, nick) })
    return order.status === 'paid' ? { number, oldNick: order.nick, nick } : 'done'
  })
  if (typeof result === 'string') return result
  void notifyNickFixed(result)
  return 'done'
}
