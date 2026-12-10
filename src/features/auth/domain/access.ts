// Who may do what: the matrix "Quem vê o quê" of the product spec, as pure functions. Every route and server
// action calls requireRole (../server/session.ts) or one of these before it reads or writes. They
// ask only for the few fields they need, so any query can select them.
import type { OrderStatus } from '@/features/orders/domain/order-status'
import type { Role } from './account'

/** The person asking, or null for a visitor. `User` fits. */
type Viewer = { id: string; role: Role } | null

/** `sellerUserId` is `sellers.userId`: null while the seller has no login account. */
type OfSeller = { sellerUserId: string | null }
type OfBuyer = { buyerId: string }
type WithStatus = { status: OrderStatus }

/** Refused access: 401 means "log in first", 403 means "this account may not". */
export class AccessError extends Error {
  readonly status: 401 | 403

  constructor(status: 401 | 403) {
    super(status === 401 ? 'A login is needed.' : 'This account may not do this.')
    this.name = 'AccessError'
    this.status = status
  }
}

/** The role lists for requireRole, when no record is involved yet. */
export const rolesThat = {
  /** The seller is not here: the matrix gives that account items, not purchases. */
  createOrders: ['buyer', 'owner'],
  usePanel: ['seller', 'owner'],
  /** Settings, legal texts, users. */
  manageStore: ['owner'],
} as const satisfies Record<string, readonly Role[]>

/** The store owner. Also the whole rule to cancel or refund, hide a review or deactivate a user. */
export function isOwner(user: Viewer): boolean {
  return user?.role === 'owner'
}

/** Sells this item. An account that went back to `buyer` no longer does, even if still linked. */
export function isSellerOfItem(user: Viewer, item: OfSeller): boolean {
  return user !== null && user.role !== 'buyer' && user.id === item.sellerUserId
}

/** Serves this order. `sellerUserId` is of the order's seller, not of the item's today. */
export function isSellerOfOrder(user: Viewer, order: OfSeller): boolean {
  return isSellerOfItem(user, order)
}

/** Bought this order, whatever role the account has today. Also who may edit the order's review. */
export function isBuyerOfOrder(user: Viewer, order: OfBuyer): boolean {
  return user !== null && user.id === order.buyerId
}

/** The owner, or the order's seller: a payment without stock is for the owner alone to solve. */
function canServeOrder(user: Viewer, order: OfSeller & WithStatus): boolean {
  return isOwner(user) || (isSellerOfOrder(user, order) && order.status !== 'paid_out_of_stock')
}

/** Sees the order, reads its chat and writes in it. */
export function canSeeOrder(user: Viewer, order: OfBuyer & OfSeller & WithStatus): boolean {
  return canServeOrder(user, order) || isBuyerOfOrder(user, order)
}

/** The seller knows the buyer by name and nick; the e-mail is for the owner only. */
export function canSeeBuyerEmail(user: Viewer): boolean {
  return isOwner(user)
}

/** Creates (with the new item's seller), edits or deactivates an item or kit. Nobody deletes one. */
export function canEditItem(user: Viewer, item: OfSeller): boolean {
  return isOwner(user) || isSellerOfItem(user, item)
}

/** The buyer fixes the own nick until paying; the owner, until the item is sent. */
export function canEditNick(user: Viewer, order: OfBuyer & WithStatus): boolean {
  if (order.status === 'paid') return isOwner(user)
  return order.status === 'awaiting_payment' && (isOwner(user) || isBuyerOfOrder(user, order))
}

/** Marks "enviado". Who may ask; whether the order can move is transitionOrder's answer. */
export function canMarkShipped(user: Viewer, order: OfSeller & WithStatus): boolean {
  return canServeOrder(user, order)
}

/** Marks "entregue": the buyer, or the owner as support. Never the seller. */
export function canMarkDelivered(user: Viewer, order: OfBuyer): boolean {
  return isOwner(user) || isBuyerOfOrder(user, order)
}

/** Writes the review. Only who bought it: the owner hides a review, never writes one for others. */
export function canReviewOrder(user: Viewer, order: OfBuyer & WithStatus): boolean {
  return isBuyerOfOrder(user, order) && order.status === 'delivered'
}
