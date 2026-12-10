import 'server-only'

// Creates an order: takes the stock and writes the order in one transaction, so neither exists
// without the other. The price, the name and the stock come from the database; the buyer only says
// which item, how many and for which character.
import { and, desc, eq, gt, inArray, lte, min, sql } from 'drizzle-orm'
import { db, type Transaction } from '@/db/client'
import { items, lastNicks, orders, users } from '@/db/schema'
import { AccessError, rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import { reserveStock, stockItemIdsOf } from '@/features/catalog/server/stock'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { getSettings } from '@/features/settings/server/queries'
import { env } from '@/lib/env'
import { EXPIRED_PIX_LIMIT, PAUSE_HOURS, pausedByExpiredPix } from '../domain/unpaid'
import { storeChanged } from '@/lib/store-cache'

/**
 * Orders one account may have waiting for the Pix at the same time. Without a
 * limit, one account could hold the stock of the whole shop without paying.
 */
export const MAX_UNPAID_ORDERS = 1

/** A purchase as asked for. The nick is already checked and without spaces around it. */
export type OrderRequest = {
  slug: string
  quantity: number
  nick: string
  /** The version of the terms the buyer accepted. */
  termsVersion: number
  /** Made up by the checkout page each time it is drawn (`orders.checkoutKey`). */
  checkoutKey: string
}

/**
 * Why there is no order; `closed` is a store without terms of purchase, and
 * `tooManyExpired` the pause after Pix left to expire.
 */
export type OrderRefusal =
  | 'closed'
  | 'termsChanged'
  | 'tooManyUnpaid'
  | 'tooManyExpired'
  | 'soldOut'
  | 'notEnough'
  | 'belowMinimum'

/** The new order's number, or why there is none; the pause says until when. */
export type OrderResult =
  | { number: number }
  | { refusal: Exclude<OrderRefusal, 'tooManyExpired'> }
  | { refusal: 'tooManyExpired'; until: Date }

/**
 * Creates the order and returns its number, or says why not (and then nothing was written). The same
 * request twice, even at the same time, is one order. Throws AccessError for who may not buy.
 */
export async function createOrder(user: User | null, request: OrderRequest): Promise<OrderResult> {
  const buyer = requireRole(user, rolesThat.createOrders)
  // Read before the transaction, which already holds one of the pool's connections.
  const [settings, gameServer] = await Promise.all([getSettings(), getCurrentGameServer()])
  if (!settings || settings.termsVersion === null) return { refusal: 'closed' }
  if (request.termsVersion !== settings.termsVersion) return { refusal: 'termsChanged' }
  if (!gameServer) return { refusal: 'soldOut' }
  const { minOrderCents, pixExpiryMinutes, termsVersion } = settings

  const result = await db.transaction(async (tx): Promise<OrderResult> => {
    // One purchase of this buyer at a time: a double click waits here and finds the order of the
    // first one, and the count of unpaid orders cannot be passed by forms that arrive together.
    const [account] = await tx
      .select({ deactivatedAt: users.deactivatedAt })
      .from(users)
      .where(eq(users.id, buyer.id))
      .for('no key update')
    // Deactivated since the request began: to the store, nobody is logged in.
    if (!account || account.deactivatedAt) throw new AccessError(401)

    const [item] = await tx
      .select({
        id: items.id,
        kind: items.kind,
        sellerId: items.sellerId,
        gameServerId: items.gameServerId,
        name: items.name,
        priceCents: items.priceCents,
        imageKey: items.imageKey,
      })
      .from(items)
      .where(
        and(
          eq(items.gameServerId, gameServer.id),
          eq(items.slug, request.slug),
          eq(items.active, true),
        ),
      )
      // Waits for an edit of the kit, which changes its price and its pieces together. Sales do not wait for
      // each other here.
      .for('key share')
    if (!item) return { refusal: 'soldOut' }

    const { quantity, nick, checkoutKey } = request
    const [sent] = await tx
      .select({ number: orders.number })
      .from(orders)
      .where(
        and(
          eq(orders.buyerId, buyer.id),
          eq(orders.checkoutKey, checkoutKey),
          eq(orders.itemId, item.id),
          eq(orders.quantity, quantity),
          eq(orders.nick, nick),
        ),
      )
    if (sent) return sent

    // One past its time counts no more, even before the routine (every 60 s) expires it.
    const unpaid = await tx.$count(
      orders,
      and(
        eq(orders.buyerId, buyer.id),
        eq(orders.status, 'awaiting_payment'),
        gt(orders.expiresAt, sql`now()`),
      ),
    )
    if (unpaid >= MAX_UNPAID_ORDERS) return { refusal: 'tooManyUnpaid' }

    if (pausedByExpiredPix(buyer.email, env.demoMode)) {
      // The Pix left to expire in the last PAUSE_HOURS, the latest first: the ones the routine expired, and
      // the ones past their time that it has not seen yet. The buyer cannot cancel one waiting for the Pix.
      const ranOut = await tx
        .select({ expiresAt: orders.expiresAt })
        .from(orders)
        .where(
          and(
            eq(orders.buyerId, buyer.id),
            inArray(orders.status, ['awaiting_payment', 'expired']),
            lte(orders.expiresAt, sql`now()`),
            gt(orders.expiresAt, sql`now() - make_interval(hours => ${PAUSE_HOURS})`),
          ),
        )
        .orderBy(desc(orders.expiresAt))
        .limit(EXPIRED_PIX_LIMIT)
      if (ranOut.length >= EXPIRED_PIX_LIMIT) {
        // Free again once the older of them is PAUSE_HOURS old.
        const until = new Date(ranOut.at(-1)!.expiresAt.getTime() + PAUSE_HOURS * 3_600_000)
        return { refusal: 'tooManyExpired', until }
      }
    }

    const totalCents = item.priceCents * quantity
    if (totalCents < minOrderCents) return { refusal: 'belowMinimum' }

    const stockItemIds = await stockItemIdsOf(tx, item)
    if (!(await reserveStock(tx, stockItemIds, quantity))) {
      return { refusal: (await unitsLeft(tx, stockItemIds)) > 0 ? 'notEnough' : 'soldOut' }
    }

    // The database's clock, which the expiry and every step of the order read too.
    const acceptedAt = sql`now()`
    const [order] = await tx
      .insert(orders)
      .values({
        buyerId: buyer.id,
        sellerId: item.sellerId,
        gameServerId: item.gameServerId,
        itemId: item.id,
        itemName: item.name,
        itemPriceCents: item.priceCents,
        itemImageKey: item.imageKey,
        stockItemIds,
        quantity,
        totalCents,
        nick,
        level20ConfirmedAt: acceptedAt,
        termsVersion,
        termsAcceptedAt: acceptedAt,
        // The database's clock, which the expiry reads too (expire.ts).
        expiresAt: sql`now() + make_interval(mins => ${pixExpiryMinutes})`,
        checkoutKey,
      })
      .returning({ number: orders.number })

    await tx
      .insert(lastNicks)
      .values({ userId: buyer.id, gameServerId: item.gameServerId, nick })
      .onConflictDoUpdate({
        target: [lastNicks.userId, lastNicks.gameServerId],
        set: { nick, updatedAt: acceptedAt },
      })
    return order!
  })
  // The stock it took shows on the store's pages; a refusal changed nothing.
  if (!('refusal' in result)) storeChanged()
  return result
}

/** The units that can still be bought of something made of these items. */
async function unitsLeft(tx: Transaction, itemIds: number[]): Promise<number> {
  if (itemIds.length === 0) return 0
  const [row] = await tx
    .select({ units: min(items.stock) })
    .from(items)
    .where(inArray(items.id, itemIds))
  return row?.units ?? 0
}
