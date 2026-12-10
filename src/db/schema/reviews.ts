// Table `reviews`: what the buyer says about a delivered order (product spec, "avaliacoes"). Written only by
// src/features/reviews/server/reviews.ts, which copies the item and the buyer from the order.
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, text } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'
import { items } from './items'
import { orders } from './orders'
import { users } from './users'

/** One per order. Plain text: it is never rendered as HTML. */
export const reviews = pgTable(
  'reviews',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer()
      .notNull()
      .unique('reviews_order_unique')
      .references(() => orders.id),
    /** The order's item or kit: whose page shows it. A kit's review is not of its pieces. */
    itemId: integer()
      .notNull()
      .references(() => items.id),
    buyerId: text()
      .notNull()
      .references(() => users.id),
    stars: integer().notNull(),
    /** Null when the person only chose the stars. */
    comment: text(),
    /** False hides it from everybody but who wrote it, and from the average. Only the owner changes it. */
    visible: boolean().notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index('reviews_item_idx').on(table.itemId, table.createdAt),
    check('reviews_stars_range', sql`stars BETWEEN 1 AND 5`),
    check('reviews_comment_length', sql`char_length(comment) BETWEEN 1 AND 500`),
  ],
)
