import 'server-only'

// Writes the demo reviews (../domain/demo-reviews.ts), each with its buyer and its delivered order. The orders
// stay as the first run wrote them, without a chat; the reviews are written again, with fresh dates and visible.
import { and, inArray, sql } from 'drizzle-orm'
import type { Transaction } from '@/db/client'
import { orders, reviews, users } from '@/db/schema'
import { demoReviewers, demoReviews, type DemoReview } from '../domain/demo-reviews'
import { demoOrderRow, type SeededItem } from './demo-orders'

const MINUTE = 60_000

/** Paid, shipped and delivered a little before the review. */
const datesOf = (reviewedAt: Date) =>
  [60, 50, 45].map((minutes) => new Date(reviewedAt.getTime() - minutes * MINUTE))

/** Writes them all and returns how many there are. */
export async function saveDemoReviews(
  tx: Transaction,
  items: Map<string, SeededItem>,
  termsVersion: number,
): Promise<number> {
  const now = Date.now()
  const accounts = await tx
    .insert(users)
    .values(demoReviewers)
    .onConflictDoUpdate({ target: users.email, set: { name: sql`excluded.name` } })
    .returning({ id: users.id, email: users.email })
  const idOf = new Map(accounts.map((account) => [account.email, account.id]))
  const buyerId = (review: DemoReview) => idOf.get(demoReviewers[review.reviewer]!.email)!
  const reviewedAt = (review: DemoReview) => new Date(now - review.minutesAgo * MINUTE)

  const keys = demoReviews.map((review) => review.checkoutKey)
  const findOrders = async () => {
    const rows = await tx
      .select({ id: orders.id, checkoutKey: orders.checkoutKey })
      .from(orders)
      // By the buyer too: a person could send one of these keys with an order of their own.
      .where(and(inArray(orders.buyerId, [...idOf.values()]), inArray(orders.checkoutKey, keys)))
    return new Map(rows.map((row) => [row.checkoutKey, row.id]))
  }
  const existing = await findOrders()
  // Only the missing ones: an insert that finds its row would burn a number of the sequence.
  const missing = demoReviews.filter((review) => !existing.has(review.checkoutKey))
  if (missing.length > 0) {
    await tx.insert(orders).values(
      missing.map((review) => ({
        ...demoOrderRow(items.get(review.itemSlug)!, {
          checkoutKey: review.checkoutKey,
          quantity: 1,
          status: 'delivered',
          dates: datesOf(reviewedAt(review)),
        }),
        buyerId: buyerId(review),
        nick: demoReviewers[review.reviewer]!.name,
        termsVersion,
      })),
    )
  }

  const orderIds = missing.length > 0 ? await findOrders() : existing
  await tx.delete(reviews).where(inArray(reviews.orderId, [...orderIds.values()]))
  await tx.insert(reviews).values(
    demoReviews.map((review) => ({
      orderId: orderIds.get(review.checkoutKey)!,
      itemId: items.get(review.itemSlug)!.id,
      buyerId: buyerId(review),
      stars: review.stars,
      comment: review.comment,
      createdAt: reviewedAt(review),
    })),
  )
  return demoReviews.length
}
