// Table `order_reads`: how far each person has read the chat of each order. The panel's "Mensagem nova"
// comes from it (src/features/orders/server/panel.ts).
import { integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core'
import { orders } from './orders'
import { users } from './users'

/** One row per order and person, from the first time that person opened the chat with something in it. */
export const orderReads = pgTable(
  'order_reads',
  {
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A `messages.id`: everything up to it was on this person's screen. It only grows. */
    lastMessageId: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.userId] })],
)
