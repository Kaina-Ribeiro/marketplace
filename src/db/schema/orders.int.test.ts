// Integration tests for the `orders` table: what the database itself guarantees, whatever code
// writes to it.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { orderStatuses } from '@/features/orders/domain/order-status'
import { createCatalogBase, createItem, createKit, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder, type NewOrder } from '@/test/orders'
import { items, kitPieces, orders } from '.'

beforeEach(resetCatalog)

async function setUp() {
  const base = await createCatalogBase()
  const item = await createItem(base, { priceCents: 1800 })
  const buyer = await createBuyer()
  return { base, item, buyer }
}

/** The name of the constraint (or the column) that refused `write`, or null when it passed. */
async function refusedBy(write: Promise<unknown>): Promise<string | null> {
  try {
    await write
    return null
  } catch (error) {
    const cause = (error as { cause?: { constraint?: string; column?: string } }).cause
    return cause?.constraint ?? cause?.column ?? 'unknown'
  }
}

it('has the same states as the code', () => {
  expect(orders.status.enumValues).toEqual(orderStatuses)
})

it('numbers the orders from 1001, one by one', async () => {
  const { item, buyer } = await setUp()
  const created = [await createOrder(buyer.id, item), await createOrder(buyer.id, item)]
  expect(created.map((order) => order.number)).toEqual([1001, 1002])
})

it('keeps the name, price, image and pieces of the purchase when the kit changes', async () => {
  const { base, buyer } = await setUp()
  const hat = await createItem(base)
  const weapon = await createItem(base)
  const pieces = [
    { id: hat.id, role: 'hat' as const },
    { id: weapon.id, role: 'weapon' as const },
  ]
  const kit = await createKit(base, pieces, {
    name: 'Kit Ronin',
    imageKey: 'old',
    priceCents: 6999,
  })
  const order = await createOrder(buyer.id, kit, { stockItemIds: [hat.id, weapon.id] })

  await db
    .update(items)
    .set({ name: 'Kit 2', imageKey: 'new', priceCents: 1 })
    .where(eq(items.id, kit.id))
  await db.delete(kitPieces).where(eq(kitPieces.pieceId, weapon.id))

  const [row] = await db.select().from(orders).where(eq(orders.id, order.id))
  expect(row).toMatchObject({
    itemName: 'Kit Ronin',
    itemImageKey: 'old',
    itemPriceCents: 6999,
    stockItemIds: [hat.id, weapon.id],
  })
})

describe('refuses', () => {
  const now = new Date()
  const bad: [string, Partial<NewOrder>, string][] = [
    ['no units', { quantity: 0 }, 'orders_quantity_positive'],
    ['a free item', { itemPriceCents: 0 }, 'orders_item_price_cents_positive'],
    [
      'a total that is not price x quantity',
      { quantity: 2, totalCents: 1800 },
      'orders_total_cents',
    ],
    ['an empty nick', { nick: '' }, 'orders_nick_trimmed'],
    ['a nick with spaces around it', { nick: ' Rafa_OB ' }, 'orders_nick_trimmed'],
    ['a nick with a line break at the end', { nick: 'Rafa_OB\n' }, 'orders_nick_trimmed'],
    ['a nick with a tab at the start', { nick: '\tRafa_OB' }, 'orders_nick_trimmed'],
    ['no item to take the stock from', { stockItemIds: [] }, 'orders_stock_item_ids'],
    ['a payment id without its provider', { provider: null }, 'orders_provider_payment_complete'],
    [
      'a paid order without its date',
      { status: 'paid', paidAt: null },
      'orders_paid_at_matches_status',
    ],
    [
      'a payment date on an expired order',
      { status: 'expired', paidAt: now },
      'orders_paid_at_matches_status',
    ],
    [
      'a paid order without its payment',
      { status: 'paid', provider: null, providerPaymentId: null },
      'orders_paid_has_payment',
    ],
    [
      'a shipped order without its date',
      { status: 'shipped', shippedAt: null },
      'orders_shipped_at_matches_status',
    ],
    [
      'a shipping date before the shipping',
      { status: 'paid', shippedAt: now },
      'orders_shipped_at_matches_status',
    ],
    [
      'a delivered order without its date',
      { status: 'delivered', deliveredAt: null },
      'orders_delivered_at_matches_status',
    ],
    [
      'a delivery date before the delivery',
      { status: 'shipped', deliveredAt: now },
      'orders_delivered_at_matches_status',
    ],
    [
      'a refund of an order that goes on',
      { status: 'paid', refundedAt: new Date(), refundedBy: 'x' },
      'orders_refunded_is_cancelled',
    ],
    [
      'a refund by nobody',
      { status: 'cancelled', refundedAt: new Date() },
      'orders_refunded_complete',
    ],
  ]

  it.each(bad)('%s', async (_name, values, constraint) => {
    const { item, buyer } = await setUp()
    expect(await refusedBy(createOrder(buyer.id, item, values))).toBe(constraint)
  })

  it('the same payment on two orders, but not the same id at another provider', async () => {
    const { item, buyer } = await setUp()
    const payment = { provider: 'a', providerPaymentId: '42' }
    await createOrder(buyer.id, item, payment)
    expect(await refusedBy(createOrder(buyer.id, item, payment))).toBe(
      'orders_provider_payment_unique',
    )
    expect(await refusedBy(createOrder(buyer.id, item, { ...payment, provider: 'b' }))).toBeNull()
  })

  it('never confuses two orders that have no payment yet', async () => {
    const { item, buyer } = await setUp()
    const none = { provider: null, providerPaymentId: null }
    await createOrder(buyer.id, item, none)
    expect(await refusedBy(createOrder(buyer.id, item, none))).toBeNull()
  })

  it('deleting an item that was sold', async () => {
    const { item, buyer } = await setUp()
    await createOrder(buyer.id, item)
    expect(await refusedBy(db.delete(items).where(eq(items.id, item.id)).execute())).toBe(
      'orders_item_id_items_id_fk',
    )
  })
})
