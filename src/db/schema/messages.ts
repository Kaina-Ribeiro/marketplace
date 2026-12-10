// Table `messages`: the chat of an order (product spec, "mensagens"), with what people write and one line for
// each step of the order. Inserted only by appendMessage()
// (src/features/orders/server/messages.ts), which keeps the ids of one order in the order in which
// they become visible: the chat reads "everything after id N" and would otherwise lose messages.
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { orders } from './orders'
import { users } from './users'

/**
 * As whom the message was written, at that moment: the role of an account may change later. `owner` is
 * the store speaking as support; `system` is a step of the order.
 */
export const messageAuthor = pgEnum('message_author', ['buyer', 'seller', 'owner', 'system'])

/** Messages are never edited nor deleted. Plain text: it is never rendered as HTML. */
export const messages = pgTable(
  'messages',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer()
      .notNull()
      .references(() => orders.id),
    author: messageAuthor().notNull(),
    /** Empty only for `system`. */
    authorId: text().references(() => users.id),
    /** Empty only with a photo. */
    text: text().notNull(),
    /**
     * The photo of the message in the storage (`chat/<uuid>`, features/media/server/chat-photos.ts) and
     * its size in pixels. The key never leaves the server.
     */
    photoKey: text(),
    photoWidth: integer(),
    photoHeight: integer(),
    /** Made up by the browser for each message, so sending it again is the same message. */
    requestKey: uuid(),
    /** The clock when the row is written, not when its transaction began: it grows with the id. */
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    index('messages_order_idx').on(table.orderId, table.id),
    unique('messages_request_unique').on(table.orderId, table.authorId, table.requestKey),
    unique('messages_photo_unique').on(table.photoKey),
    check(
      'messages_text_length',
      sql`char_length(text) <= 1000 AND (text <> '' OR photo_key IS NOT NULL)`,
    ),
    check(
      'messages_photo_complete',
      sql`num_nonnulls(photo_key, photo_width, photo_height) IN (0, 3)`,
    ),
    check('messages_system_has_no_author', sql`(author = 'system') = (author_id IS NULL)`),
  ],
)
