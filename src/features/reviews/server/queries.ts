import 'server-only'

// What anybody may read of the reviews: the average and the list of an item or kit. The reviews of the demo
// orders are made up (`pnpm seed`), so only demo mode shows them and counts them, whatever is in the database.
import { and, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { accounts, orders, reviews, users } from '@/db/schema'
import type { Rating } from '@/features/catalog/domain/numbers'
import { DEMO_PROVIDER } from '@/features/demo/domain/demo-data'
import { env } from '@/lib/env'
import { publicName, type PublicReview } from '../domain/review'

/** The most reviews a page lists, the newest ones. The average and the count are of all of them. */
export const MAX_LISTED = 100

const isShown = () =>
  and(
    eq(reviews.visible, true),
    env.demoMode ? undefined : or(isNull(orders.provider), ne(orders.provider, DEMO_PROVIDER)),
  )

/** Whether this account logs in with Google, which gives the person's real name. */
export const hasGoogle = sql<boolean>`exists (
  select 1 from ${accounts}
  where ${accounts.userId} = ${users.id} and ${accounts.providerId} = 'google')`

/** The rating of each of these items that has one. */
export async function getRatings(itemIds: number[]): Promise<Map<number, Rating>> {
  if (itemIds.length === 0) return new Map()
  const rows = await db
    .select({
      itemId: reviews.itemId,
      average: sql<number>`avg(${reviews.stars})::float8`,
      count: sql<number>`count(*)::integer`,
    })
    .from(reviews)
    .innerJoin(orders, eq(orders.id, reviews.orderId))
    .where(and(inArray(reviews.itemId, itemIds), isShown()))
    .groupBy(reviews.itemId)
  return new Map(rows.map(({ itemId, average, count }) => [itemId, { average, count }]))
}

/** The reviews of an item or kit, the newest first, and the server's clock for "há 2 dias". */
export async function getItemReviews(
  itemId: number,
): Promise<{ reviews: PublicReview[]; now: string }> {
  const rows = await db
    .select({
      stars: reviews.stars,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      name: users.name,
      hasGoogle,
    })
    .from(reviews)
    .innerJoin(orders, eq(orders.id, reviews.orderId))
    .innerJoin(users, eq(users.id, reviews.buyerId))
    .where(and(eq(reviews.itemId, itemId), isShown()))
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(MAX_LISTED)
  return {
    reviews: rows.map(({ name, hasGoogle, createdAt, ...review }) => ({
      ...review,
      author: publicName(name, hasGoogle),
      createdAt: createdAt.toISOString(),
    })),
    now: new Date().toISOString(),
  }
}
