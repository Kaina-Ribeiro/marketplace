// Unit tests of the access rules: the edge of each rule. The matrix "Quem vê o quê" of the product spec, line
// by line, is in ../server/access-matrix.test.ts.
import { describe, expect, it } from 'vitest'
import { orderStatuses } from '@/features/orders/domain/order-status'
import {
  canEditItem,
  canEditNick,
  canMarkDelivered,
  canMarkShipped,
  canReviewOrder,
  canSeeOrder,
  isBuyerOfOrder,
  isOwner,
  isSellerOfItem,
  isSellerOfOrder,
} from './access'

const buyer = { id: 'rafa', role: 'buyer' as const }
const seller = { id: 'lumi', role: 'seller' as const }
const owner = { id: 'bel', role: 'owner' as const }
const order = { buyerId: 'rafa', sellerUserId: 'lumi', status: 'paid' as const }

describe('isOwner', () => {
  it('is only about the role', () => {
    expect([null, buyer, seller, owner].map(isOwner)).toEqual([false, false, false, true])
  })
})

describe('isSellerOfItem and isSellerOfOrder', () => {
  it('match the login account of the seller profile', () => {
    expect(isSellerOfItem(seller, { sellerUserId: 'lumi' })).toBe(true)
    expect(isSellerOfItem(seller, { sellerUserId: 'another-seller' })).toBe(false)
    expect(isSellerOfOrder(seller, order)).toBe(true)
    expect(isSellerOfOrder(seller, { sellerUserId: 'another-seller' })).toBe(false)
  })

  it('refuse everyone when the seller profile has no account', () => {
    for (const user of [null, buyer, seller, owner]) {
      expect(isSellerOfItem(user, { sellerUserId: null })).toBe(false)
      expect(isSellerOfOrder(user, { sellerUserId: null })).toBe(false)
    }
  })

  it('refuse an account that lost the seller role but is still linked to the profile', () => {
    expect(isSellerOfItem({ id: 'lumi', role: 'buyer' }, { sellerUserId: 'lumi' })).toBe(false)
    expect(isSellerOfOrder({ id: 'lumi', role: 'buyer' }, order)).toBe(false)
  })

  it('accept an owner who also sells', () => {
    expect(isSellerOfItem(owner, { sellerUserId: 'bel' })).toBe(true)
  })
})

describe('isBuyerOfOrder', () => {
  it('is about who bought, whatever role the person has today', () => {
    expect(isBuyerOfOrder(buyer, order)).toBe(true)
    expect(isBuyerOfOrder({ id: 'rafa', role: 'seller' }, order)).toBe(true)
    expect(isBuyerOfOrder({ id: 'bia', role: 'buyer' }, order)).toBe(false)
    expect(isBuyerOfOrder(null, order)).toBe(false)
  })
})

describe('canSeeOrder', () => {
  it('hides a payment without stock from the seller, not from the buyer who paid', () => {
    const outOfStock = { ...order, status: 'paid_out_of_stock' as const }
    expect(canSeeOrder(seller, outOfStock)).toBe(false)
    expect(canSeeOrder(buyer, outOfStock)).toBe(true)
    expect(canSeeOrder(owner, outOfStock)).toBe(true)
  })
})

describe('canEditNick', () => {
  it('is the buyer until paying, and the owner until the order is sent', () => {
    const canEdit = (user: typeof buyer | typeof owner) =>
      orderStatuses.filter((status) => canEditNick(user, { ...order, status }))
    expect(canEdit(buyer)).toEqual(['awaiting_payment'])
    expect(canEdit(owner)).toEqual(['awaiting_payment', 'paid'])
  })
})

describe('canReviewOrder', () => {
  it('opens only when the order is delivered', () => {
    const open = orderStatuses.filter((status) => canReviewOrder(buyer, { ...order, status }))
    expect(open).toEqual(['delivered'])
  })

  it('accepts only the person who bought a delivered order', () => {
    const delivered = { ...order, status: 'delivered' as const }
    expect(canReviewOrder(buyer, delivered)).toBe(true)
    for (const user of [null, seller, owner, { id: 'bia', role: 'buyer' as const }]) {
      expect(canReviewOrder(user, delivered)).toBe(false)
    }
  })
})

describe('order steps and items', () => {
  it('the seller ships, the buyer confirms, neither does the other step', () => {
    expect([canMarkShipped(seller, order), canMarkShipped(buyer, order)]).toEqual([true, false])
    expect([canMarkDelivered(seller, order), canMarkDelivered(buyer, order)]).toEqual([false, true])
  })

  it('the seller cannot ship an order the seller cannot see', () => {
    expect(canMarkShipped(seller, { ...order, status: 'paid_out_of_stock' })).toBe(false)
  })

  it('the owner edits an item of any seller, even one without an account', () => {
    expect(canEditItem(owner, { sellerUserId: null })).toBe(true)
    expect(canEditItem(seller, { sellerUserId: null })).toBe(false)
  })
})
