// Integration tests of transitionOrder against the real Postgres: every pair of states, late and
// repeated calls, and two calls at the same time.
import { asc, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { messages, orders } from '@/db/schema'
import { createCatalogBase, createItem, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder, type NewOrder } from '@/test/orders'
import { race } from '@/test/race'
import { stepTexts } from '../domain/messages'
import { canMove, orderStatuses, type OrderStatus } from '../domain/order-status'
import { transitionOrder } from './transition'

beforeEach(resetCatalog)

async function newOrder(status: OrderStatus, values: Partial<NewOrder> = {}) {
  const item = await createItem(await createCatalogBase())
  return createOrder((await createBuyer()).id, item, { ...values, status })
}

async function read(id: number) {
  const [row] = await db.select().from(orders).where(eq(orders.id, id))
  return row!
}

/** The lines the steps left in the order's chat. */
async function steps(orderId: number) {
  const rows = await db
    .select({ author: messages.author, authorId: messages.authorId, text: messages.text })
    .from(messages)
    .where(eq(messages.orderId, orderId))
    .orderBy(asc(messages.id))
  expect(rows.every((row) => row.author === 'system' && row.authorId === null)).toBe(true)
  return rows.map((row) => row.text)
}

const pairs = orderStatuses.flatMap((from) => orderStatuses.map((to) => [from, to] as const))

describe('every pair of states', () => {
  it.each(pairs.filter(([from, to]) => canMove(from, to)))('%s -> %s changes', async (from, to) => {
    const order = await newOrder(from)
    expect(await transitionOrder(order.id, from, to)).toBe(true)
    expect((await read(order.id)).status).toBe(to)
  })

  it.each(pairs.filter(([from, to]) => !canMove(from, to)))(
    '%s -> %s returns false and changes nothing',
    async (from, to) => {
      const order = await newOrder(from)
      expect(await transitionOrder(order.id, from, to, { qrCode: 'other' })).toBe(false)
      expect(await read(order.id)).toEqual(order)
      expect(await steps(order.id)).toEqual([])
    },
  )
})

describe('the line of each step in the chat', () => {
  it('follows the order, with the words of the screen', async () => {
    const { id } = await newOrder('awaiting_payment')
    await transitionOrder(id, 'awaiting_payment', 'paid')
    await transitionOrder(id, 'paid', 'shipped')
    await transitionOrder(id, 'shipped', 'delivered')
    expect(await steps(id)).toEqual(['Pix aprovado', 'Enviado no correio do jogo', 'Entregue'])
  })

  it.each([
    ['awaiting_payment', 'expired', 'O prazo para pagar acabou'],
    ['expired', 'paid_out_of_stock', 'O Pix chegou depois do prazo e o item já tinha esgotado'],
    ['shipped', 'cancelled', 'Pedido cancelado'],
  ] as const)('%s -> %s', async (from, to, text) => {
    const { id } = await newOrder(from)
    await transitionOrder(id, from, to)
    expect(await steps(id)).toEqual([text])
  })

  it('is not written when the order could not change', async () => {
    const order = await newOrder('awaiting_payment')
    const taken = await newOrder('paid')
    const extra = { provider: taken.provider, providerPaymentId: taken.providerPaymentId }
    await expect(transitionOrder(order.id, 'awaiting_payment', 'paid', extra)).rejects.toThrow()
    expect(await read(order.id)).toEqual(order)
    expect(await steps(order.id)).toEqual([])
  })
})

describe('the date of each step', () => {
  it.each([
    ['awaiting_payment', 'paid', 'paidAt'],
    ['expired', 'paid_out_of_stock', 'paidAt'],
    ['paid', 'shipped', 'shippedAt'],
    ['shipped', 'delivered', 'deliveredAt'],
  ] as const)(
    '%s -> %s writes only %s, from the clock of the database',
    async (from, to, column) => {
      const before = await newOrder(from)
      const start = Date.now()
      // The database's clock, as the expiry reads it (audit 2026-12-09, O11): now() of the transaction.
      const databaseNow = await db.transaction(async (tx) => {
        const { rows } = await tx.execute<{ now: string }>(sql`SELECT now()::text AS now`)
        await transitionOrder(before.id, from, to, {}, tx)
        return rows[0]!.now
      })

      const { [column]: date, updatedAt, ...after } = await read(before.id)
      expect(date).toBeInstanceOf(Date)
      // Compared in Postgres: it keeps microseconds, a JavaScript date only milliseconds.
      const snake = sql.identifier(column.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`))
      const { rows } = await db.execute<{ same: boolean }>(
        sql`SELECT ${snake} = ${databaseNow}::timestamptz AS same FROM orders WHERE id = ${before.id}`,
      )
      expect(rows[0]!.same).toBe(true)
      expect(updatedAt.getTime()).toBeGreaterThanOrEqual(start)
      expect(after).toEqual({
        ...before,
        status: to,
        [column]: undefined,
        updatedAt: undefined,
      })
    },
  )

  it('keeps the payment date when a shipped order is cancelled', async () => {
    const order = await newOrder('shipped')
    expect(await transitionOrder(order.id, 'shipped', 'cancelled')).toBe(true)
    expect(await read(order.id)).toMatchObject({
      paidAt: order.paidAt,
      shippedAt: order.shippedAt,
      deliveredAt: null,
    })
  })
})

describe('extra columns', () => {
  it('are written together with the state, and a given date wins', async () => {
    const order = await newOrder('awaiting_payment', { provider: null, providerPaymentId: null })
    const paidAt = new Date('2026-12-01T17:02:00Z')
    const extra = { provider: 'test', providerPaymentId: 'late-1', paidAt }
    expect(await transitionOrder(order.id, 'awaiting_payment', 'paid', extra)).toBe(true)
    expect(await read(order.id)).toMatchObject({ status: 'paid', ...extra })
  })

  it('never choose the state, nor what was bought, by whom and for how much', async () => {
    const order = await newOrder('paid')
    const sneaky = { status: 'delivered' } as object
    // @ts-expect-error The stock to give back is fixed when the order is created.
    void (() => transitionOrder(order.id, 'paid', 'cancelled', { stockItemIds: [1] }))
    // @ts-expect-error So are the buyer and the money.
    void (() => transitionOrder(order.id, 'paid', 'cancelled', { buyerId: 'x', totalCents: 1 }))
    expect(await transitionOrder(order.id, 'paid', 'shipped', sneaky)).toBe(true)
    expect((await read(order.id)).status).toBe('shipped')
  })
})

describe('inside a transaction of the caller', () => {
  it('is undone when the rest of the transaction fails', async () => {
    const order = await newOrder('awaiting_payment')
    const failing = db.transaction(async (tx) => {
      expect(await transitionOrder(order.id, 'awaiting_payment', 'expired', {}, tx)).toBe(true)
      throw new Error('the stock could not be given back')
    })
    await expect(failing).rejects.toThrow('the stock could not be given back')
    expect(await read(order.id)).toEqual(order)
    expect(await steps(order.id)).toEqual([])
  })
})

describe('late and repeated calls', () => {
  it('a second payment notice, and an expiry after the payment, change nothing', async () => {
    const order = await newOrder('awaiting_payment')
    expect(await transitionOrder(order.id, 'awaiting_payment', 'paid')).toBe(true)
    const paid = await read(order.id)

    expect(await transitionOrder(order.id, 'awaiting_payment', 'paid')).toBe(false)
    expect(await transitionOrder(order.id, 'awaiting_payment', 'expired')).toBe(false)
    expect(await read(order.id)).toEqual(paid)
  })

  it('returns false for an order that does not exist, and leaves the others alone', async () => {
    const order = await newOrder('paid')
    expect(await transitionOrder(order.id + 1, 'paid', 'shipped')).toBe(false)
    expect(await read(order.id)).toEqual(order)
  })
})

describe('two calls at the same time', () => {
  it.each([
    ['the payment and the expiry', 'awaiting_payment', 'paid', 'expired'],
    ['a late payment seen with and without stock', 'expired', 'paid', 'paid_out_of_stock'],
    ['the shipping and the cancellation', 'paid', 'shipped', 'cancelled'],
    ['the confirmation and the cancellation', 'shipped', 'delivered', 'cancelled'],
  ] as const)('%s: only one wins, and the order is in its state', async (_name, from, a, b) => {
    const { id } = await newOrder(from)
    const won = await race(
      'orders',
      [id],
      [() => transitionOrder(id, from, a), () => transitionOrder(id, from, b)],
    )
    expect(won.filter(Boolean)).toHaveLength(1)
    expect((await read(id)).status).toBe(won[0] ? a : b)
    expect(await steps(id)).toEqual([stepTexts[won[0] ? a : b]])
  })

  it('the same step five times: it happens once, with one line in the chat', async () => {
    const { id } = await newOrder('awaiting_payment')
    const expire = () => transitionOrder(id, 'awaiting_payment', 'expired')
    const won = await race('orders', [id], Array(5).fill(expire))
    expect(won.filter(Boolean)).toHaveLength(1)
    expect(await steps(id)).toEqual(['O prazo para pagar acabou'])
  })
})
