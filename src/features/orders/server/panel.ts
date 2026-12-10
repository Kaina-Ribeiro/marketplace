import 'server-only'

// What the panel reads about the orders. The seller gets the orders of her own items; the owner gets all of
// them, with what only the owner sees (`support`). Each function checks who is asking before it reads.
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { cache } from 'react'
import { db } from '@/db/client'
import { items, kitPieces, messages, orderReads, orders, sellers, users } from '@/db/schema'
import { AccessError, canSeeBuyerEmail, isOwner, rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import { toImage, type CatalogImage } from '@/features/catalog/server/cards'
import type { ItemPage } from '@/features/catalog/server/item-page'
import { isLate, sendBy } from '@/features/settings/domain/store-hours'
import { getSettings } from '@/features/settings/server/queries'
import type { MessageAuthor } from '../domain/messages'
import { parseOrderNumber } from '../domain/order-number'
import type { OrderStatus } from '../domain/order-status'
import type { PanelView } from '../domain/panel'

/** An order as the panel shows it. Name, price and picture are the order's own copies; dates are ISO. */
export type PanelOrder = {
  number: number
  status: OrderStatus
  nick: string
  buyerName: string
  name: string
  image: CatalogImage | null
  quality: ItemPage['quality']
  kind: ItemPage['kind']
  saleUnit: string | null
  quantity: number
  /** How many items one unit takes: the pieces of a kit. For `unitsText`. */
  pieces: number
  /**
   * The pieces of a kit that was bought; empty for an item. Which ones is the order's own list; their names
   * and pictures are today's. `role` is null for one that left the kit.
   */
  kitPieces: {
    role: 'outfit' | 'hat' | 'weapon' | null
    name: string
    image: CatalogImage | null
  }[]
  totalCents: number
  paidAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  /** "Enviar até", only while the order waits to be sent; null also without settings. */
  sendBy: string | null
  /** That time is over. */
  late: boolean
  /** The last thing a person wrote in the chat. `text` is empty only with a photo. */
  lastMessage: {
    author: Exclude<MessageAuthor, 'system'>
    mine: boolean
    text: string
    hasPhoto: boolean
    createdAt: string
  } | null
  /** "Mensagem nova": someone else wrote after this person last had the chat open. */
  hasNewMessage: boolean
  /** "Só a dona vê": null for the seller. */
  support: {
    /** Null when Discord or Google did not say it is verified: the one stored is not an address. */
    buyerEmail: string | null
    /** The Pix has to be given back, and nobody said "Já devolvi" yet. */
    refundDue: boolean
    refundedAt: string | null
    /** The name of who gave it back. */
    refundedBy: string | null
  } | null
}

/** How many orders "Todos" brings at a time. The other lists are short: what is in them has to be done. */
export const PANEL_PAGE_SIZE = 50

/** Paid and then given up: the Pix goes back by hand (task 3.4 may do it by itself). */
const refundDue = and(
  inArray(orders.status, ['paid_out_of_stock', 'cancelled']),
  isNull(orders.refundedAt),
)!

/** The orders this person may see, with the rule of `canSeeOrder` in SQL. Needs `sellers` in the query. */
const ordersOf = (user: User): SQL | undefined =>
  isOwner(user)
    ? undefined
    : and(eq(sellers.userId, user.id), ne(orders.status, 'paid_out_of_stock'))

const iso = (date: Date | null) => date?.toISOString() ?? null

async function readOrders(
  user: User,
  where: SQL | undefined,
  order: SQL[],
  limit?: number,
): Promise<PanelOrder[]> {
  const owner = isOwner(user)
  const refunder = alias(users, 'refunder')
  const last = db
    .select({
      author: messages.author,
      authorId: messages.authorId,
      text: messages.text,
      photoKey: messages.photoKey,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(and(eq(messages.orderId, orders.id), ne(messages.author, 'system')))
    .orderBy(desc(messages.id))
    .limit(1)
    .as('last_message')
  const query = db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      nick: orders.nick,
      buyerName: users.name,
      name: orders.itemName,
      imageKey: orders.itemImageKey,
      quality: items.quality,
      kind: items.kind,
      saleUnit: items.saleUnit,
      quantity: orders.quantity,
      pieces: sql<number>`cardinality(${orders.stockItemIds})`,
      totalCents: orders.totalCents,
      paidAt: orders.paidAt,
      shippedAt: orders.shippedAt,
      deliveredAt: orders.deliveredAt,
      last: {
        author: last.author,
        authorId: last.authorId,
        text: last.text,
        photoKey: last.photoKey,
        createdAt: last.createdAt,
      },
      hasNewMessage: sql<boolean>`EXISTS (
        SELECT 1 FROM ${messages}
        WHERE ${messages.orderId} = ${orders.id}
          AND ${messages.id} > coalesce(${orderReads.lastMessageId}, 0)
          AND ${messages.authorId} <> ${user.id})`,
      // By design, the seller's query does not even read the address.
      buyerEmail: canSeeBuyerEmail(user)
        ? sql<string | null>`CASE WHEN ${users.emailVerified} THEN ${users.email} END`
        : sql<null>`NULL`,
      refundDue: sql<boolean>`${refundDue}`,
      refundedAt: orders.refundedAt,
      refundedBy: refunder.name,
    })
    .from(orders)
    .innerJoin(sellers, eq(sellers.id, orders.sellerId))
    .innerJoin(items, eq(items.id, orders.itemId))
    .innerJoin(users, eq(users.id, orders.buyerId))
    .leftJoin(refunder, eq(refunder.id, orders.refundedBy))
    .leftJoin(orderReads, and(eq(orderReads.orderId, orders.id), eq(orderReads.userId, user.id)))
    .leftJoinLateral(last, sql`true`)
    .where(and(ordersOf(user), where))
    .orderBy(...order)
  const [settings, rows] = await Promise.all([
    getSettings(),
    limit === undefined ? query : query.limit(limit),
  ])
  const pieces = await kitPiecesOf(rows.filter((row) => row.kind === 'kit').map((row) => row.id))
  const now = new Date()
  return rows.map((row) => {
    const due = row.status === 'paid' && settings ? sendBy(row.paidAt!, settings) : null
    return {
      number: row.number,
      status: row.status,
      nick: row.nick,
      buyerName: row.buyerName,
      name: row.name,
      image: toImage(row.imageKey),
      quality: row.quality,
      kind: row.kind,
      saleUnit: row.saleUnit,
      quantity: row.quantity,
      pieces: row.pieces,
      kitPieces: pieces.get(row.id) ?? [],
      totalCents: row.totalCents,
      paidAt: iso(row.paidAt),
      shippedAt: iso(row.shippedAt),
      deliveredAt: iso(row.deliveredAt),
      sendBy: iso(due),
      late: due !== null && isLate(due, now),
      lastMessage: row.last && {
        author: row.last.author as Exclude<MessageAuthor, 'system'>,
        mine: row.last.authorId === user.id,
        text: row.last.text,
        hasPhoto: row.last.photoKey !== null,
        createdAt: row.last.createdAt.toISOString(),
      },
      hasNewMessage: row.hasNewMessage,
      support: owner
        ? {
            buyerEmail: row.buyerEmail,
            refundDue: row.refundDue,
            refundedAt: iso(row.refundedAt),
            refundedBy: row.refundedBy,
          }
        : null,
    }
  })
}

/** The pieces each of these orders of a kit took, in the kit's order. */
async function kitPiecesOf(orderIds: number[]): Promise<Map<number, PanelOrder['kitPieces']>> {
  const byOrder = new Map<number, PanelOrder['kitPieces']>()
  if (orderIds.length === 0) return byOrder
  const rows = await db
    .select({
      orderId: orders.id,
      role: kitPieces.role,
      name: items.name,
      imageKey: items.imageKey,
    })
    .from(orders)
    .innerJoin(items, sql`${items.id} = ANY(${orders.stockItemIds})`)
    .leftJoin(kitPieces, and(eq(kitPieces.kitId, orders.itemId), eq(kitPieces.pieceId, items.id)))
    .where(inArray(orders.id, orderIds))
    .orderBy(asc(orders.id), asc(kitPieces.sortOrder), asc(items.id))
  for (const { orderId, imageKey, ...piece } of rows) {
    const pieces = byOrder.get(orderId) ?? []
    byOrder.set(orderId, [...pieces, { ...piece, image: toImage(imageKey) }])
  }
  return byOrder
}

/** How many orders wait for something. */
export type PanelCounts = { toSend: number; sent: number; refundDue: number }

/** The numbers on the tabs and on the menu, which ask for them once per page. */
export const getPanelCounts = cache(async (asking: User | null): Promise<PanelCounts> => {
  const user = requireRole(asking, rolesThat.usePanel)
  const [row] = await db
    .select({
      toSend: sql<number>`count(*) FILTER (WHERE ${orders.status} = 'paid')::int`,
      sent: sql<number>`count(*) FILTER (WHERE ${orders.status} = 'shipped')::int`,
      refundDue: sql<number>`count(*) FILTER (WHERE ${refundDue})::int`,
    })
    .from(orders)
    .innerJoin(sellers, eq(sellers.id, orders.sellerId))
    .where(and(ordersOf(user), or(inArray(orders.status, ['paid', 'shipped']), refundDue)))
  return { ...row!, refundDue: isOwner(user) ? row!.refundDue : 0 }
})

/** Which list, and for `all` what to look for and how much of it. */
export type PanelQuery = {
  view: PanelView
  /** A part of the nick, or the order's number. */
  search?: string
  /** How many pages, from the newest order on: the page grows, and a link brings back what it showed. */
  pages?: number
}

/** The order of each list: sent by the one paid first, which is also the first deadline (`sendBy`). */
const lists: Record<PanelView, { where: SQL; order: SQL[] }> = {
  to_send: { where: eq(orders.status, 'paid'), order: [asc(orders.paidAt), asc(orders.id)] },
  sent: { where: eq(orders.status, 'shipped'), order: [desc(orders.shippedAt), desc(orders.id)] },
  refund_due: { where: refundDue, order: [asc(orders.paidAt), asc(orders.id)] },
  all: { where: isNotNull(orders.paidAt), order: [desc(orders.number)] },
}

function found(search: string): SQL | undefined {
  const text = search.trim()
  if (text === '') return undefined
  const number = parseOrderNumber(text)
  return or(
    ilike(orders.nick, `%${text.replace(/[\\%_]/g, '\\$&')}%`),
    number === null ? undefined : eq(orders.number, number),
  )
}

/**
 * One list of the panel. `all` has every order that was ever paid, in pages: `more` says whether there is
 * another one after these. `refund_due` is the owner's: the seller gets a 403.
 */
export async function getPanelOrders(
  asking: User | null,
  { view, search = '', pages = 1 }: PanelQuery,
): Promise<{ orders: PanelOrder[]; more: boolean; now: string }> {
  const user = requireRole(asking, rolesThat.usePanel)
  if (view === 'refund_due' && !isOwner(user)) throw new AccessError(403)
  const { where, order } = lists[view]
  const now = new Date().toISOString()
  if (view !== 'all') return { orders: await readOrders(user, where, order), more: false, now }
  const size = PANEL_PAGE_SIZE * pages
  const rows = await readOrders(user, and(where, found(search)), order, size + 1)
  return { orders: rows.slice(0, size), more: rows.length > size, now }
}

/**
 * The order with this number, in any state. Throws AccessError for who may not see it here: an order that
 * does not exist answers exactly like another seller's. Its chat is getOrderPage.
 */
export async function getPanelOrder(asking: User | null, number: number): Promise<PanelOrder> {
  const user = requireRole(asking, rolesThat.usePanel)
  const [order] = await readOrders(user, eq(orders.number, number), [])
  if (!order) throw new AccessError(403)
  return order
}
