// The matrix "Quem vê o quê" of the product spec: one test per line, with everything that person may do.
// The rules hold for every route and server action that uses them.
import { expect, it } from 'vitest'
import type { Role } from '../domain/account'
import {
  canEditItem,
  canEditNick,
  canMarkDelivered,
  canMarkShipped,
  canReviewOrder,
  canSeeBuyerEmail,
  canSeeOrder,
  isBuyerOfOrder,
  isOwner,
  isSellerOfOrder,
  rolesThat,
} from '../domain/access'
import { requireRole } from './session'

type Person = { id: string; name: string; email: string; role: Role } | null

const person = (id: string, role: Role) => ({ id, name: id, email: `${id}@marketplace.test`, role })

// Rafa bought an item of Lumi. "Another" is about people of that order seen by someone else.
const item = { sellerUserId: 'lumi' }
const order = { buyerId: 'rafa', sellerUserId: 'lumi' }
const unpaid = { ...order, status: 'awaiting_payment' as const }
const paid = { ...order, status: 'paid' as const }
const shipped = { ...order, status: 'shipped' as const }
const delivered = { ...order, status: 'delivered' as const }
const review = { buyerId: 'rafa' }

function hasRole(user: Person, roles: readonly Role[]): boolean {
  try {
    requireRole(user, roles)
    return true
  } catch {
    return false
  }
}

const cells: Record<string, (user: Person) => boolean> = {
  // Sees
  'see the order and its chat': (user) => canSeeOrder(user, paid),
  'see the buyer e-mail': canSeeBuyerEmail,
  'enter the panel': (user) => hasRole(user, rolesThat.usePanel),
  'see and edit settings, users and legal texts': (user) => hasRole(user, rolesThat.manageStore),
  // Creates
  'create an order': (user) => hasRole(user, rolesThat.createOrders),
  'create an item or kit': (user) => hasRole(user, rolesThat.usePanel) && canEditItem(user, item),
  'write in the order chat': (user) => canSeeOrder(user, paid),
  'review the delivered order': (user) => canReviewOrder(user, delivered),
  // Edits
  'edit the nick before paying': (user) => canEditNick(user, unpaid),
  'edit the review': (user) => isBuyerOfOrder(user, review),
  'edit or deactivate the item': (user) => canEditItem(user, item),
  'mark the order as shipped': (user) => canMarkShipped(user, paid),
  'mark the order as delivered': (user) => canMarkDelivered(user, shipped),
  'cancel or refund the order': isOwner,
  // Deletes
  'hide a review or deactivate a user': isOwner,
}

const mayDo = (user: Person) => Object.keys(cells).filter((cell) => cells[cell]!(user))

it('Visitante: nothing beyond the public pages', () => {
  expect(mayDo(null)).toEqual([])
})

it('Comprador: the own orders, their chat, and the own nick and review', () => {
  expect(mayDo(person('rafa', 'buyer'))).toEqual([
    'see the order and its chat',
    'create an order',
    'write in the order chat',
    'review the delivered order',
    'edit the nick before paying',
    'edit the review',
    'mark the order as delivered',
  ])
})

it("Comprador: nothing of another person's order", () => {
  expect(mayDo(person('bia', 'buyer'))).toEqual(['create an order'])
})

it('Vendedor: the own items and their orders, without the e-mail, the settings or "entregue"', () => {
  const lumi = person('lumi', 'seller')
  expect(isSellerOfOrder(lumi, order)).toBe(true)
  expect(mayDo(lumi)).toEqual([
    'see the order and its chat',
    'enter the panel',
    'create an item or kit',
    'write in the order chat',
    'edit or deactivate the item',
    'mark the order as shipped',
  ])
})

it('Vendedor: nothing of the items and orders of another seller', () => {
  expect(mayDo(person('lia', 'seller'))).toEqual(['enter the panel'])
})

it("Dona: everything, except speaking as the buyer in someone else's review", () => {
  const buyersOwn = ['review the delivered order', 'edit the review']
  expect(mayDo(person('bel', 'owner'))).toEqual(
    Object.keys(cells).filter((cell) => !buyersOwn.includes(cell)),
  )
})

it('E-mail do comprador: only the owner sees it', () => {
  const people = [
    null,
    person('rafa', 'buyer'),
    person('lumi', 'seller'),
    person('bel', 'owner'),
  ] as const
  expect(people.map(canSeeBuyerEmail)).toEqual([false, false, false, true])
})
