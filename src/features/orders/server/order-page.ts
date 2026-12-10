import 'server-only'

// What the order's page and "Minhas compras" read. Each function checks who is asking before it answers.
import { desc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { items, orders, sellers, users } from '@/db/schema'
import { AccessError, canSeeOrder } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import type { ItemPage } from '@/features/catalog/server/item-page'
import { imageUrl } from '@/features/media/server/images'
import { deliveryTimeText, offHoursNotice } from '@/features/settings/domain/store-hours'
import { getSettings } from '@/features/settings/server/queries'
import { authorOf, type ChatMessage, type MessageAuthor } from '../domain/messages'
import type { OrderStatus } from '../domain/order-status'
import { getMessages } from './messages'

/** What the page of an order shows. Name, price and picture are the order's own copies. */
export type OrderPage = {
  number: number
  status: OrderStatus
  /** Who is looking: the buyer's page is the artboard. */
  viewer: Exclude<MessageAuthor, 'system'>
  /** The id of who is reading: what this browser keeps of the chat is of this person only. */
  viewerId: string
  name: string
  image: { thumb: string } | null
  quality: ItemPage['quality']
  level: number | null
  buyerName: string
  sellerName: string
  quantity: number
  totalCents: number
  nick: string
  paidAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  messages: ChatMessage[]
  deliveryTimeText: string
  /** When the store answers the chat, and what it says outside; null while there are no settings. */
  chatHours: { opensAtHour: number; closesAtHour: number; notice: string } | null
  /** The server's clock, which says what "today" is. */
  now: string
}

const image = (key: string | null) => (key ? { thumb: imageUrl(key, 'thumb') } : null)
const iso = (date: Date | null) => date?.toISOString() ?? null

/**
 * The order with this number, for who may see it. Throws AccessError otherwise: an order that does
 * not exist answers exactly like another person's.
 */
export async function getOrderPage(user: User | null, number: number): Promise<OrderPage> {
  if (!user) throw new AccessError(401)
  // The chat before the order: a step that happens in between reaches the page with the next poll, and
  // the page draws itself again. The other way round the page would show the old state for good.
  const messages = await getMessages(user, number)
  const [settings, [row]] = await Promise.all([
    getSettings(),
    db
      .select({
        buyerId: orders.buyerId,
        sellerUserId: sellers.userId,
        status: orders.status,
        name: orders.itemName,
        imageKey: orders.itemImageKey,
        quality: items.quality,
        level: items.level,
        buyerName: users.name,
        sellerName: sellers.name,
        quantity: orders.quantity,
        totalCents: orders.totalCents,
        nick: orders.nick,
        paidAt: orders.paidAt,
        shippedAt: orders.shippedAt,
        deliveredAt: orders.deliveredAt,
      })
      .from(orders)
      .innerJoin(items, eq(items.id, orders.itemId))
      .innerJoin(sellers, eq(sellers.id, orders.sellerId))
      .innerJoin(users, eq(users.id, orders.buyerId))
      .where(eq(orders.number, number)),
  ])
  if (!row || !canSeeOrder(user, row)) throw new AccessError(403)
  return {
    number,
    status: row.status,
    viewer: authorOf(user, row),
    viewerId: user.id,
    name: row.name,
    image: image(row.imageKey),
    quality: row.quality,
    level: row.level,
    buyerName: row.buyerName,
    sellerName: row.sellerName,
    quantity: row.quantity,
    totalCents: row.totalCents,
    nick: row.nick,
    paidAt: iso(row.paidAt),
    shippedAt: iso(row.shippedAt),
    deliveredAt: iso(row.deliveredAt),
    messages,
    deliveryTimeText: settings ? deliveryTimeText(settings) : '',
    chatHours: settings && {
      opensAtHour: settings.opensAtHour,
      closesAtHour: settings.closesAtHour,
      notice: offHoursNotice(settings),
    },
    now: new Date().toISOString(),
  }
}

/** One line of "Minhas compras". */
export type Purchase = {
  number: number
  status: OrderStatus
  name: string
  image: { thumb: string } | null
  quality: ItemPage['quality']
  kind: ItemPage['kind']
  saleUnit: string | null
  quantity: number
  /** How many items the order took: the pieces of a kit. */
  pieces: number
  totalCents: number
  /** When it was paid; until then, when it was made. */
  date: string
}

/** Everything this person bought, the newest first, whatever role the account has today. */
export async function getPurchases(
  user: User | null,
): Promise<{ purchases: Purchase[]; now: string }> {
  if (!user) throw new AccessError(401)
  const rows = await db
    .select({
      number: orders.number,
      status: orders.status,
      name: orders.itemName,
      imageKey: orders.itemImageKey,
      quality: items.quality,
      kind: items.kind,
      saleUnit: items.saleUnit,
      quantity: orders.quantity,
      pieces: sql<number>`cardinality(${orders.stockItemIds})`,
      totalCents: orders.totalCents,
      paidAt: orders.paidAt,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(items, eq(items.id, orders.itemId))
    .where(eq(orders.buyerId, user.id))
    .orderBy(desc(orders.id))
  return {
    purchases: rows.map(({ imageKey, paidAt, createdAt, ...row }) => ({
      ...row,
      image: image(imageKey),
      date: (paidAt ?? createdAt).toISOString(),
    })),
    now: new Date().toISOString(),
  }
}
