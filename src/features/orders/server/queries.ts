import 'server-only'

// What the checkout and the Pix page read. Each function checks who is asking before it answers.
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { items, lastNicks, orders, sellers } from '@/db/schema'
import { AccessError, canSeeOrder, rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import { itemHref } from '@/features/catalog/domain/item-page'
import { getItemPage, type ItemPage } from '@/features/catalog/server/item-page'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { imageUrl } from '@/features/media/server/images'
import { getSettings } from '@/features/settings/server/queries'
import type { OrderStatus } from '../domain/order-status'

/** What the checkout page shows. */
export type Checkout = {
  item: ItemPage
  minOrderCents: number
  /** The terms the buyer accepts; null while the store has none, and then nobody can buy. */
  termsVersion: number | null
  /** The buyer's last nick in this game server, or an empty string. */
  lastNick: string
}

/** The checkout of the item or kit with this slug, or null when it is not for sale here. */
export async function getCheckout(user: User | null, slug: string): Promise<Checkout | null> {
  const buyer = requireRole(user, rolesThat.createOrders)
  const [gameServer, settings] = await Promise.all([getCurrentGameServer(), getSettings()])
  const item = gameServer && (await getItemPage(gameServer.id, 'any', slug))
  if (!item) return null
  const [last] = await db
    .select({ nick: lastNicks.nick })
    .from(lastNicks)
    .where(and(eq(lastNicks.userId, buyer.id), eq(lastNicks.gameServerId, gameServer.id)))
  return {
    item,
    minOrderCents: settings?.minOrderCents ?? 0,
    termsVersion: settings?.termsVersion ?? null,
    lastNick: last?.nick ?? '',
  }
}

/** What the Pix page shows of an order. Name, price and picture are the order's own copies. */
export type PixPage = {
  number: number
  status: OrderStatus
  /** Until the order expires; 0 when the time is over, whatever the state. */
  secondsLeft: number
  name: string
  image: { thumb: string } | null
  quality: ItemPage['quality']
  level: number | null
  sellerName: string
  quantity: number
  totalCents: number
  nick: string
  itemPath: ReturnType<typeof itemHref>
}

/**
 * The order with this number, for who may see it. Throws AccessError otherwise: an order that does
 * not exist answers exactly like another person's.
 */
export async function getPixPage(user: User | null, number: number): Promise<PixPage> {
  if (!user) throw new AccessError(401)
  const [row] = await db
    .select({
      buyerId: orders.buyerId,
      sellerUserId: sellers.userId,
      number: orders.number,
      status: orders.status,
      secondsLeft: sql`CASE WHEN ${orders.status} = 'awaiting_payment'
        THEN greatest(0, ceil(extract(epoch FROM ${orders.expiresAt} - now()))) ELSE 0 END`.mapWith(
        Number,
      ),
      name: orders.itemName,
      imageKey: orders.itemImageKey,
      quality: items.quality,
      level: items.level,
      kind: items.kind,
      slug: items.slug,
      sellerName: sellers.name,
      quantity: orders.quantity,
      totalCents: orders.totalCents,
      nick: orders.nick,
    })
    .from(orders)
    .innerJoin(items, eq(items.id, orders.itemId))
    .innerJoin(sellers, eq(sellers.id, orders.sellerId))
    .where(eq(orders.number, number))
  if (!row || !canSeeOrder(user, row)) throw new AccessError(403)
  return {
    number: row.number,
    status: row.status,
    secondsLeft: row.secondsLeft,
    name: row.name,
    image: row.imageKey ? { thumb: imageUrl(row.imageKey, 'thumb') } : null,
    quality: row.quality,
    level: row.level,
    sellerName: row.sellerName,
    quantity: row.quantity,
    totalCents: row.totalCents,
    nick: row.nick,
    itemPath: itemHref(row),
  }
}
