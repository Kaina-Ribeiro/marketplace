import 'server-only'

// The review of one order: its buyer writes and changes it, the owner hides it. The only place that writes
// in `reviews`, besides the demo seed.
import { and, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { items, orders, reviews, users } from '@/db/schema'
import { AccessError, canReviewOrder, isOwner } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { itemHref } from '@/features/catalog/domain/item-page'
import { hit } from '@/lib/rate-limit'
import { publicName, type OwnReview, type ReviewText } from '../domain/review'
import { reviewLimit } from './limits'
import { hasGoogle } from './queries'
import { storeChanged } from '@/lib/store-cache'

/** What the order's page needs to offer the review. */
export type ReviewBox = {
  itemName: string
  /** The page where the review appears; null while the item is not on it any more. */
  itemHref: ReturnType<typeof itemHref> | null
  review: OwnReview | null
}

type Row = typeof reviews.$inferSelect

const toOwnReview = (row: Row, author: string): OwnReview => ({
  stars: row.stars,
  comment: row.comment,
  author,
  createdAt: row.createdAt.toISOString(),
  visible: row.visible,
})

/**
 * The order, for who may review it. Throws AccessError otherwise: an order that does not exist or that was
 * not delivered answers exactly like another person's.
 */
async function orderToReview(user: User | null, number: number) {
  if (!user) throw new AccessError(401)
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      buyerId: orders.buyerId,
      itemId: orders.itemId,
      name: users.name,
      hasGoogle,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.buyerId))
    .where(eq(orders.number, number))
  if (!order || !canReviewOrder(user, order)) throw new AccessError(403)
  return { ...order, userId: user.id, author: publicName(order.name, order.hasGoogle) }
}

/** The review of this order and what is around it, or null when this person has none to write. */
export async function getReviewBox(user: User | null, number: number): Promise<ReviewBox | null> {
  const [row] = await db
    .select({
      status: orders.status,
      buyerId: orders.buyerId,
      itemName: orders.itemName,
      slug: items.slug,
      kind: items.kind,
      active: items.active,
      name: users.name,
      hasGoogle,
      review: reviews,
    })
    .from(orders)
    .innerJoin(items, eq(items.id, orders.itemId))
    .innerJoin(users, eq(users.id, orders.buyerId))
    .leftJoin(reviews, eq(reviews.orderId, orders.id))
    .where(eq(orders.number, number))
  if (!row || !canReviewOrder(user, row)) return null
  return {
    itemName: row.itemName,
    itemHref: row.active ? itemHref(row) : null,
    review: row.review && toOwnReview(row.review, publicName(row.name, row.hasGoogle)),
  }
}

/** Why a review was not written. `exists` brings the one that is there, `missing` is one to change that is not. */
export type ReviewRefusal = 'too_many' | 'missing' | { exists: OwnReview }

/** Writes the review of a delivered order. An order has one: the second is refused with the first. */
export async function createReview(
  user: User | null,
  number: number,
  text: ReviewText,
): Promise<OwnReview | ReviewRefusal> {
  const order = await orderToReview(user, number)
  if (!(await hit(reviewLimit, order.userId))) return 'too_many'
  const [row] = await db
    .insert(reviews)
    .values({ ...text, orderId: order.id, itemId: order.itemId, buyerId: order.buyerId })
    .onConflictDoNothing({ target: reviews.orderId })
    .returning()
  if (row) {
    storeChanged()
    return toOwnReview(row, order.author)
  }
  const [first] = await db.select().from(reviews).where(eq(reviews.orderId, order.id))
  return { exists: toOwnReview(first!, order.author) }
}

/** Changes the review. It keeps its date, and stays hidden when the owner hid it. */
export async function editReview(
  user: User | null,
  number: number,
  { stars, comment }: ReviewText,
): Promise<OwnReview | ReviewRefusal> {
  const order = await orderToReview(user, number)
  if (!(await hit(reviewLimit, order.userId))) return 'too_many'
  const [row] = await db
    .update(reviews)
    .set({ stars, comment })
    .where(eq(reviews.orderId, order.id))
    .returning()
  if (!row) return 'missing'
  storeChanged()
  return toOwnReview(row, order.author)
}

/** The review of any order, for the owner; null when nobody reviewed it. */
export async function getOrderReview(
  user: User | null,
  number: number,
): Promise<(ReviewText & { visible: boolean }) | null> {
  if (!isOwner(user)) throw new AccessError(user ? 403 : 401)
  const [row] = await db
    .select({ stars: reviews.stars, comment: reviews.comment, visible: reviews.visible })
    .from(reviews)
    .innerJoin(orders, eq(orders.id, reviews.orderId))
    .where(eq(orders.number, number))
  return row ?? null
}

/**
 * Hides the review of this order from the item's page and from the average, or shows it again. Only the
 * owner. Returns false when the order has no review. The button is of the panel (./panel-actions.ts).
 */
export async function setReviewVisible(
  user: User | null,
  number: number,
  visible: boolean,
): Promise<boolean> {
  if (!isOwner(user)) throw new AccessError(user ? 403 : 401)
  const rows = await db
    .update(reviews)
    .set({ visible })
    .from(orders)
    .where(and(eq(orders.id, reviews.orderId), eq(orders.number, number)))
    .returning({ id: reviews.id })
  storeChanged()
  return rows.length > 0
}
