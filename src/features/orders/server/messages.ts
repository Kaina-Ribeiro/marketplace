import 'server-only'

// The messages of an order: reads them, and is the only place that writes them.
import { and, asc, eq, gt, sql } from 'drizzle-orm'
import { db, type Transaction } from '@/db/client'
import { messages, orderReads, orders, sellers } from '@/db/schema'
import { AccessError, canSeeOrder } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import {
  deleteChatPhoto,
  saveChatPhoto,
  type SavedChatPhoto,
} from '@/features/media/server/chat-photos'
import { hit } from '@/lib/rate-limit'
import { authorOf, type ChatMessage, type NewMessage } from '../domain/messages'
import { orderMessageLimit, orderPhotoLimit } from './limits'

const lockOrder = (tx: Transaction, orderId: number) =>
  tx.select({ id: orders.id }).from(orders).where(eq(orders.id, orderId)).for('no key update')

/**
 * Writes a message at the end of the order's chat. It locks the order first, until the caller's
 * transaction ends. So the messages of one order get their ids one at a time and in the order in
 * which they become visible, and "everything after id N" never skips one that was still on its way.
 */
export async function appendMessage(
  tx: Transaction,
  orderId: number,
  // Only the demo seed gives `createdAt`.
  message: Pick<
    typeof messages.$inferInsert,
    | 'author'
    | 'authorId'
    | 'text'
    | 'photoKey'
    | 'photoWidth'
    | 'photoHeight'
    | 'requestKey'
    | 'createdAt'
  >,
) {
  // A statement of its own: the insert takes its id only after the lock.
  await lockOrder(tx, orderId)
  const [row] = await tx
    .insert(messages)
    .values({ ...message, orderId })
    .returning()
  return row!
}

/**
 * The order, for who may read and write in its chat. Throws AccessError otherwise: an order that does
 * not exist answers exactly like another person's.
 */
async function orderFor(user: User, number: number) {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      buyerId: orders.buyerId,
      sellerUserId: sellers.userId,
    })
    .from(orders)
    .innerJoin(sellers, eq(sellers.id, orders.sellerId))
    .where(eq(orders.number, number))
  if (!order || !canSeeOrder(user, order)) throw new AccessError(403)
  return order
}

type Row = typeof messages.$inferSelect

/** `number` is the order's: the addresses of a photo have it and the message's id, never its key. */
function toChatMessage(row: Row, user: User, number: number): ChatMessage {
  const photo = `/api/orders/${number}/photos/${row.id}`
  return {
    id: row.id,
    author: row.author,
    mine: row.authorId === user.id,
    text: row.text,
    photo: row.photoKey
      ? {
          thumb: `${photo}/thumb`,
          full: `${photo}/full`,
          width: row.photoWidth!,
          height: row.photoHeight!,
        }
      : null,
    requestKey: row.authorId === user.id ? row.requestKey : null,
    createdAt: row.createdAt.toISOString(),
  }
}

/**
 * Remembers that this person has seen the order's chat up to this message: the panel's "Mensagem nova"
 * (./panel.ts). Never goes back, whichever of two open pages answers last.
 */
async function markRead(userId: string, orderId: number, lastMessageId: number): Promise<void> {
  await db
    .insert(orderReads)
    .values({ userId, orderId, lastMessageId })
    .onConflictDoUpdate({
      target: [orderReads.orderId, orderReads.userId],
      set: { lastMessageId: sql`greatest(${orderReads.lastMessageId}, excluded.last_message_id)` },
    })
}

/**
 * The order's messages with an id above `after` (0 for all of them), oldest first, for a person who has the
 * chat open: they count as read. A list that only shows a piece of the chat never calls this.
 */
export async function getMessages(
  user: User | null,
  number: number,
  after = 0,
): Promise<ChatMessage[]> {
  if (!user) throw new AccessError(401)
  const order = await orderFor(user, number)
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.orderId, order.id), gt(messages.id, after)))
    .orderBy(asc(messages.id))
  const last = rows.at(-1)
  if (last) await markRead(user.id, order.id, last.id)
  return rows.map((row) => toChatMessage(row, user, number))
}

/** The message this person already sent in this order with this key. */
async function sentWith(tx: Transaction | typeof db, user: User, orderId: number, key: string) {
  const [row] = await tx
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.orderId, orderId),
        eq(messages.authorId, user.id),
        eq(messages.requestKey, key),
      ),
    )
  return row
}

/**
 * Writes what the person typed (already checked by cleanMessage) and returns it, or null when this
 * person has written too much in the last minute. The same key again, from the same person in the same
 * order, is the message that is already there: it is returned and counts for nothing.
 */
export async function sendMessage(
  user: User | null,
  number: number,
  { text, requestKey }: NewMessage,
): Promise<ChatMessage | null> {
  if (!user) throw new AccessError(401)
  const order = await orderFor(user, number)
  const row = await db.transaction(async (tx) => {
    // The same message sent twice at the same time: the second one waits here and finds the first.
    await lockOrder(tx, order.id)
    const sent = await sentWith(tx, user, order.id, requestKey)
    if (sent) return sent
    if (!(await hit(orderMessageLimit, user.id, tx))) return null
    const author = authorOf(user, order)
    return appendMessage(tx, order.id, { author, authorId: user.id, text, requestKey })
  })
  return row && toChatMessage(row, user, number)
}

/**
 * Whether this person may send a photo with this key now: the message, when it is already there, or
 * 'too_many'. Asked before the photo is received, which is what costs.
 */
export async function askToSendPhoto(
  user: User,
  number: number,
  requestKey: string,
): Promise<ChatMessage | 'too_many' | 'go'> {
  const order = await orderFor(user, number)
  const sent = await sentWith(db, user, order.id, requestKey)
  if (sent) return toChatMessage(sent, user, number)
  return (await hit(orderPhotoLimit, user.id)) ? 'go' : 'too_many'
}

/**
 * Writes a message with a photo and returns it. The photo is stored before the order is locked, so a slow
 * storage holds nobody. When two sendings with the same key arrive together, each one stores its own and
 * the second deletes it: the photo of a message is never written twice.
 */
export async function sendPhoto(
  user: User,
  number: number,
  { text, requestKey }: NewMessage,
  file: Buffer,
): Promise<ChatMessage> {
  const order = await orderFor(user, number)
  const photo = await saveChatPhoto(file)
  let row: Row
  try {
    row = await db.transaction(async (tx) => {
      await lockOrder(tx, order.id)
      const sent = await sentWith(tx, user, order.id, requestKey)
      if (sent) return sent
      return appendMessage(tx, order.id, {
        author: authorOf(user, order),
        authorId: user.id,
        text,
        requestKey,
        photoKey: photo.key,
        photoWidth: photo.width,
        photoHeight: photo.height,
      })
    })
  } catch (error) {
    await dropUnused(order.id, photo).catch(() => {})
    throw error
  }
  if (row.photoKey !== photo.key) await deleteChatPhoto(photo.key).catch(() => {})
  return toChatMessage(row, user, number)
}

/**
 * Deletes the photo of a message that was not written. A transaction can fail here and still have ended
 * well in Postgres (its answer was lost), so the database says whether the photo is in use, after the
 * order's lock is free. When it cannot say, the photo stays: a file too many, never evidence too few.
 */
async function dropUnused(orderId: number, photo: SavedChatPhoto) {
  const used = await db.transaction(async (tx) => {
    await lockOrder(tx, orderId)
    return tx.select().from(messages).where(eq(messages.photoKey, photo.key))
  })
  if (used.length === 0) await deleteChatPhoto(photo.key)
}

/** The storage key of the photo of one message of this order, for who may read its chat, or null. */
export async function photoKeyOf(
  user: User,
  number: number,
  messageId: number,
): Promise<string | null> {
  const order = await orderFor(user, number)
  const [row] = await db
    .select({ key: messages.photoKey })
    .from(messages)
    .where(and(eq(messages.orderId, order.id), eq(messages.id, messageId)))
  return row?.key ?? null
}
