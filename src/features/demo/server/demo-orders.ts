import 'server-only'

// Writes the demo buyer's orders and their chats (`demoOrders`). The seed is the one place outside
// features/orders that sets an order's state, and the one that deletes messages and reviews: running it again
// puts each demo order back where the demo begins, with fresh times. Other orders are never touched.
import { and, eq, inArray } from 'drizzle-orm'
import type { Transaction } from '@/db/client'
import { messages, orders, reviews } from '@/db/schema'
import { stepTexts } from '@/features/orders/domain/messages'
import { appendMessage } from '@/features/orders/server/messages'
import { DEMO_PROVIDER, demoOrders, demoOrderSteps, type DemoOrder } from '../domain/demo-data'

/** A seeded item as an order copies it, with the items whose stock it would take. */
export type SeededItem = {
  id: number
  name: string
  priceCents: number
  imageKey: string | null
  sellerId: number
  gameServerId: number
  stockItemIds: number[]
}

/** The demo orders that already exist, locked: orders before items is the order of every lock. */
export async function lockDemoOrders(tx: Transaction, buyerId: string) {
  const rows = await tx
    .select({ id: orders.id, checkoutKey: orders.checkoutKey })
    .from(orders)
    .where(
      and(
        eq(orders.buyerId, buyerId),
        inArray(
          orders.checkoutKey,
          demoOrders.map((order) => order.checkoutKey),
        ),
      ),
    )
    .orderBy(orders.id)
    .for('update')
  return new Map(rows.map((row) => [row.checkoutKey, row.id]))
}

/** The columns of a demo order that its state, its dates and its item decide. */
export function demoOrderRow(
  item: SeededItem,
  {
    checkoutKey,
    quantity,
    status,
    dates: [paidAt, shippedAt, deliveredAt],
  }: {
    checkoutKey: string
    quantity: number
    status: DemoOrder['status']
    dates: (Date | null)[]
  },
) {
  const createdAt = new Date(paidAt!.getTime() - 2 * 60_000)
  return {
    sellerId: item.sellerId,
    gameServerId: item.gameServerId,
    itemId: item.id,
    itemName: item.name,
    itemPriceCents: item.priceCents,
    itemImageKey: item.imageKey,
    stockItemIds: item.stockItemIds,
    quantity,
    totalCents: item.priceCents * quantity,
    level20ConfirmedAt: createdAt,
    termsAcceptedAt: createdAt,
    status,
    provider: DEMO_PROVIDER,
    providerPaymentId: checkoutKey,
    expiresAt: new Date(createdAt.getTime() + 15 * 60_000),
    paidAt,
    shippedAt,
    deliveredAt,
    checkoutKey,
    createdAt,
  }
}

const stepOrder = ['paid', 'shipped', 'delivered'] as const

/** When each step of the order happened; null for the ones still to come. */
function datesOf(order: DemoOrder, now: number) {
  const reached = stepOrder.indexOf(order.status)
  return stepOrder.map((step, index) =>
    index > reached
      ? null
      : new Date(now - (order.paidMinutesAgo - demoOrderSteps[step].after) * 60_000),
  )
}

/** Writes every demo order; `existing` is what lockDemoOrders found. */
export async function saveDemoOrders(
  tx: Transaction,
  {
    buyer,
    sellerUserId,
    items,
    termsVersion,
    existing,
  }: {
    buyer: { id: string; nick: string }
    sellerUserId: string
    items: Map<string, SeededItem>
    termsVersion: number
    existing: Map<string, number>
  },
): Promise<void> {
  const now = Date.now()
  for (const order of demoOrders) {
    const item = items.get(order.itemSlug)!
    const dates = datesOf(order, now)
    const values = {
      ...demoOrderRow(item, { ...order, dates }),
      buyerId: buyer.id,
      nick: buyer.nick,
      termsVersion,
      // A demo order that was cancelled in the panel comes back whole.
      refundedAt: null,
      refundedBy: null,
    }
    // Not an upsert: the insert it tries first would burn a number of the sequence at every run.
    let id = existing.get(order.checkoutKey)
    if (id === undefined) {
      const [row] = await tx.insert(orders).values(values).returning({ id: orders.id })
      id = row!.id
    } else {
      await tx.update(orders).set(values).where(eq(orders.id, id))
      await tx.delete(messages).where(eq(messages.orderId, id))
      await tx.delete(reviews).where(eq(reviews.orderId, id))
    }

    for (const [index, step] of stepOrder.entries()) {
      const at = dates[index]
      if (!at) break
      await appendMessage(tx, id, { author: 'system', text: stepTexts[step], createdAt: at })
      const { reply } = demoOrderSteps[step]
      if (reply) {
        await appendMessage(tx, id, {
          author: 'seller',
          authorId: sellerUserId,
          text: reply,
          createdAt: at,
        })
      }
    }
  }
}
