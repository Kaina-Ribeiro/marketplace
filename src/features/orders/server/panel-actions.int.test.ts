// Integration tests of the panel's buttons on an order, against the real Postgres: who may, from which
// state, what happens to the stock and the chat, and that a double click does it once.
import { asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { items, lastNicks, messages, orders, sellers } from '@/db/schema'
import type { Role, User } from '@/features/auth/domain/account'
import { createCatalogBase, createItem, createSeller, resetCatalog } from '@/test/catalog'
import { createBuyer, createOrder, type NewOrder } from '@/test/orders'
import { race } from '@/test/race'
import { redirectOf } from '@/test/request'
import { orderStatuses, type OrderStatus } from '../domain/order-status'
import { deliverOrder } from './deliver'
import {
  cancelPaidOrder,
  correctNick,
  markDelivered,
  markRefunded,
  markShipped,
} from './panel-actions'

const { current, refreshed } = vi.hoisted(() => ({
  current: { user: null as User | null },
  refreshed: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ refresh: refreshed }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

let base: Awaited<ReturnType<typeof createCatalogBase>>
let item: typeof items.$inferSelect
let buyer: User
let seller: User
let otherSeller: User
let owner: User

const person = async (name: string, role: Role): Promise<User> => ({
  ...(await createBuyer(name)),
  role,
})

beforeEach(async () => {
  await resetCatalog()
  refreshed.mockClear()
  base = await createCatalogBase()
  item = await createItem(base, { stock: 5 })
  buyer = await createBuyer()
  seller = await person('Lumi', 'seller')
  otherSeller = await person('Lia', 'seller')
  owner = await person('Bel', 'owner')
  await db.update(sellers).set({ userId: seller.id }).where(eq(sellers.id, base.seller.id))
  const lia = await createSeller('Lia')
  await db.update(sellers).set({ userId: otherSeller.id }).where(eq(sellers.id, lia.id))
  current.user = owner
})

const newOrder = (status: OrderStatus, values: Partial<NewOrder> = {}) =>
  createOrder(buyer.id, item, { status, quantity: 2, ...values })
const read = async (id: number) => (await db.select().from(orders).where(eq(orders.id, id)))[0]!
const stock = async () => (await db.select().from(items).where(eq(items.id, item.id)))[0]!.stock
const lines = async () =>
  (await db.select().from(messages).orderBy(asc(messages.id))).map((m) => `${m.author}: ${m.text}`)

/** The order and everything around it, to say that nothing changed. */
const everything = async (id: number) => ({
  order: await read(id),
  stock: await stock(),
  lines: await lines(),
})

const notFound = { digest: expect.stringContaining('404') as string }
const nick = (value: string, again = value) => ({ nick: value, nickAgain: again })

describe('who may', () => {
  const buttons = {
    markShipped: (n: number) => markShipped(n),
    markDelivered: (n: number) => markDelivered(n),
    cancelPaidOrder: (n: number) => cancelPaidOrder(n, 'paid', true),
    markRefunded: (n: number) => markRefunded(n),
    correctNick: (n: number) => correctNick(n, nick('Outro')),
  }
  const names = Object.keys(buttons) as (keyof typeof buttons)[]

  it.each(names)('%s: not the buyer, not another seller, not the 404 of no order', async (name) => {
    const order = await newOrder('paid')
    const before = await everything(order.id)
    for (const user of [buyer, otherSeller, await person('Ana', 'buyer')]) {
      current.user = user
      await expect(buttons[name](order.number)).rejects.toMatchObject(notFound)
    }
    current.user = owner
    await expect(buttons[name](order.number + 1)).rejects.toMatchObject(notFound)
    expect(await everything(order.id)).toEqual(before)
  })

  it.each(names)('%s: without a login, goes to the login and back to the panel', async (name) => {
    const order = await newOrder('paid')
    current.user = null
    expect(await redirectOf(buttons[name](order.number))).toBe('/entrar?voltar=%2Fpainel')
    expect((await read(order.id)).status).toBe('paid')
  })

  it.each(names.filter((name) => name !== 'markShipped'))(
    '%s: not the seller of the order',
    async (name) => {
      current.user = seller
      for (const status of ['paid', 'shipped', 'cancelled'] as const) {
        const order = await newOrder(status)
        await expect(buttons[name](order.number)).rejects.toMatchObject(notFound)
        expect(await read(order.id)).toEqual(order)
      }
    },
  )

  it.each(names)('%s: refuses what is not the number of an order', async (name) => {
    for (const number of ['1001', -1, 1.5, null, { gt: 0 }]) {
      await expect(buttons[name](number as number)).rejects.toThrow()
    }
  })
})

describe('"Marcar como enviado"', () => {
  it.each(['seller', 'owner'])('the %s ships a paid order, once', async (who) => {
    current.user = who === 'seller' ? seller : owner
    const order = await newOrder('paid')
    expect(await markShipped(order.number)).toBe('done')
    const shipped = await read(order.id)
    expect(shipped).toMatchObject({ status: 'shipped', shippedAt: expect.any(Date) as Date })
    expect(refreshed).toHaveBeenCalledOnce()

    expect(await markShipped(order.number)).toBe('done')
    expect(await read(order.id)).toEqual(shipped)
    expect(await lines()).toEqual(['system: Enviado no correio do jogo'])
  })

  it('a double click at the same moment ships once', async () => {
    const order = await newOrder('paid')
    const click = () => markShipped(order.number)
    expect(await race('orders', [order.id], [click, click])).toEqual(['done', 'done'])
    expect(await lines()).toEqual(['system: Enviado no correio do jogo'])
  })

  it.each(['awaiting_payment', 'expired', 'cancelled', 'paid_out_of_stock'] as const)(
    'changes nothing in a %s order, and shows how it is',
    async (status) => {
      const order = await newOrder(status)
      const before = await everything(order.id)
      expect(await markShipped(order.number)).toBe('refused')
      expect(await everything(order.id)).toEqual(before)
      expect(refreshed).toHaveBeenCalledOnce()
    },
  )

  it('the seller does not even see a payment without stock', async () => {
    const order = await newOrder('paid_out_of_stock')
    current.user = seller
    await expect(markShipped(order.number)).rejects.toMatchObject(notFound)
  })
})

describe('"Marcar como entregue", as support', () => {
  it('delivers a shipped order, once', async () => {
    const order = await newOrder('shipped')
    expect(await markDelivered(order.number)).toBe('done')
    expect(await markDelivered(order.number)).toBe('done')
    expect((await read(order.id)).status).toBe('delivered')
    expect(await lines()).toEqual(['system: Entregue'])
  })

  it('does not skip the shipping', async () => {
    const order = await newOrder('paid')
    expect(await markDelivered(order.number)).toBe('refused')
    expect(await read(order.id)).toEqual(order)
  })
})

describe('cancelling', () => {
  it('a paid order gives the stock back once, and the refund stays due', async () => {
    const order = await newOrder('paid')
    expect(await cancelPaidOrder(order.number, 'paid', false)).toBe('done')
    expect(await cancelPaidOrder(order.number, 'paid', false)).toBe('done')
    expect(await read(order.id)).toMatchObject({ status: 'cancelled', refundedAt: null })
    expect(await stock()).toBe(7)
    expect(await lines()).toEqual(['system: Pedido cancelado'])
  })

  it('a double click at the same moment gives the stock back once', async () => {
    const order = await newOrder('paid')
    const click = () => cancelPaidOrder(order.number, 'paid', true)
    expect(await race('orders', [order.id], [click, click])).toEqual(['done', 'done'])
    expect(await stock()).toBe(7)
    expect(await lines()).toEqual(['system: Pedido cancelado', 'system: Pix devolvido'])
  })

  it("gives back each piece of a kit, from the order's own list", async () => {
    const piece = await createItem(base, { stock: 1 })
    const order = await newOrder('paid', { stockItemIds: [item.id, piece.id] })
    await cancelPaidOrder(order.number, 'paid', false)
    const rows = await db.select().from(items).orderBy(asc(items.id))
    expect(rows.map((row) => row.stock)).toEqual([7, 3])
  })

  it('a shipped order gives no stock back: the item is already with the buyer', async () => {
    const order = await newOrder('shipped')
    expect(await cancelPaidOrder(order.number, 'shipped', false)).toBe('done')
    expect(await read(order.id)).toMatchObject({
      status: 'cancelled',
      shippedAt: order.shippedAt,
    })
    expect(await stock()).toBe(5)
  })

  it('a payment without stock has no stock to give back', async () => {
    const order = await newOrder('paid_out_of_stock')
    expect(await cancelPaidOrder(order.number, 'paid_out_of_stock', true)).toBe('done')
    expect(await read(order.id)).toMatchObject({ status: 'cancelled', refundedBy: owner.id })
    expect(await stock()).toBe(5)
  })

  it('with "Já devolvi" records the refund, also in an order cancelled a moment ago', async () => {
    const order = await newOrder('paid')
    await cancelPaidOrder(order.number, 'paid', false)
    expect(await cancelPaidOrder(order.number, 'paid', true)).toBe('done')
    expect(await read(order.id)).toMatchObject({
      refundedAt: expect.any(Date) as Date,
      refundedBy: owner.id,
    })
    expect(await lines()).toEqual(['system: Pedido cancelado', 'system: Pix devolvido'])
  })

  it('is refused when the order was shipped after the page was drawn', async () => {
    const order = await newOrder('shipped')
    expect(await cancelPaidOrder(order.number, 'paid', true)).toBe('refused')
    expect(await read(order.id)).toEqual(order)
    expect(await stock()).toBe(5)
    expect(refreshed).toHaveBeenCalledOnce()
  })

  it('against a shipping at the same moment, only one happens and the stock says which', async () => {
    const order = await newOrder('paid')
    const [cancelled, shipped] = await race(
      'orders',
      [order.id],
      [() => cancelPaidOrder(order.number, 'paid', false), () => markShipped(order.number)],
    )
    expect([cancelled, shipped].sort()).toEqual(['done', 'refused'])
    const { status } = await read(order.id)
    expect(status).toBe(cancelled === 'done' ? 'cancelled' : 'shipped')
    expect(await stock()).toBe(cancelled === 'done' ? 7 : 5)
  })

  it('against the receipt at the same moment, only one happens', async () => {
    const order = await newOrder('shipped')
    const [cancelled, received] = await race<unknown>(
      'orders',
      [order.id],
      [
        () => cancelPaidOrder(order.number, 'shipped', false),
        () => deliverOrder(buyer, order.number),
      ],
    )
    expect(cancelled === 'done').toBe(received === false)
    expect((await lines()).length).toBe(1)
  })

  it.each(['awaiting_payment', 'expired', 'delivered'] as const)(
    'has no button for a %s order, and refuses one made up',
    async (status) => {
      const order = await newOrder(status)
      for (const from of orderStatuses) {
        const answer = cancelPaidOrder(order.number, from as 'paid', true)
        if (from === 'paid' || from === 'shipped' || from === 'paid_out_of_stock') {
          expect(await answer).toBe('refused')
        } else await expect(answer).rejects.toThrow()
      }
      expect(await read(order.id)).toEqual(order)
    },
  )

  it('needs to know whether the Pix was given back', async () => {
    const order = await newOrder('paid')
    for (const refunded of ['true', undefined, 1]) {
      const answer = cancelPaidOrder(order.number, 'paid', refunded as unknown as boolean)
      await expect(answer).rejects.toThrow()
    }
    expect(await read(order.id)).toEqual(order)
  })
})

describe('"Já devolvi"', () => {
  it('records who and when, once', async () => {
    const order = await newOrder('cancelled')
    expect(await markRefunded(order.number)).toBe('done')
    const refunded = await read(order.id)
    expect(refunded).toMatchObject({ status: 'cancelled', refundedBy: owner.id })
    expect(Math.abs(Date.now() - refunded.refundedAt!.getTime())).toBeLessThan(10_000)

    current.user = await person('Teodoro', 'owner')
    expect(await markRefunded(order.number)).toBe('done')
    expect(await read(order.id)).toEqual(refunded)
    expect(await lines()).toEqual(['system: Pix devolvido'])
  })

  it('a double click at the same moment records once', async () => {
    const order = await newOrder('cancelled')
    const click = () => markRefunded(order.number)
    expect(await race('orders', [order.id], [click, click])).toEqual(['done', 'done'])
    expect(await lines()).toEqual(['system: Pix devolvido'])
  })

  it('closes an order paid without stock', async () => {
    const order = await newOrder('paid_out_of_stock')
    expect(await markRefunded(order.number)).toBe('done')
    expect(await read(order.id)).toMatchObject({ status: 'cancelled', refundedBy: owner.id })
    expect(await lines()).toEqual(['system: Pedido cancelado', 'system: Pix devolvido'])
    expect(await stock()).toBe(5)
  })

  it.each(['awaiting_payment', 'expired', 'paid', 'shipped', 'delivered'] as const)(
    'has nothing to record in a %s order',
    async (status) => {
      const order = await newOrder(status)
      expect(await markRefunded(order.number)).toBe('refused')
      expect(await read(order.id)).toEqual(order)
    },
  )
})

describe('"Corrigir o nick"', () => {
  it.each(['awaiting_payment', 'paid'] as const)(
    'changes it in a %s order, once',
    async (status) => {
      const order = await newOrder(status, { nick: 'MestreYury' })
      expect(await correctNick(order.number, nick(' MestreYuri '))).toEqual({ answer: 'done' })
      expect(await correctNick(order.number, nick('MestreYuri'))).toEqual({ answer: 'done' })
      expect(await read(order.id)).toMatchObject({ nick: 'MestreYuri', status })
      expect(await lines()).toEqual(['system: Nick corrigido de MestreYury para MestreYuri'])
    },
  )

  it.each(['shipped', 'delivered', 'cancelled', 'expired', 'paid_out_of_stock'] as const)(
    'is too late in a %s order',
    async (status) => {
      const order = await newOrder(status)
      expect(await correctNick(order.number, nick('Outro'))).toEqual({ answer: 'refused' })
      expect(await read(order.id)).toEqual(order)
      expect(await lines()).toEqual([])
    },
  )

  it('follows the rules of the checkout: typed twice, exactly the same', async () => {
    const order = await newOrder('paid')
    expect(await correctNick(order.number, nick('Ana', 'ana'))).toEqual({
      errors: { nickAgain: 'Os dois nicks precisam ser iguais.' },
    })
    expect(await correctNick(order.number, nick('  '))).toEqual({
      errors: { nick: 'Digite o nick do personagem.' },
    })
    await expect(
      correctNick(order.number, { nick: 1, nickAgain: 1 } as unknown as ReturnType<typeof nick>),
    ).rejects.toThrow()
    expect(await read(order.id)).toEqual(order)
  })

  it('against a shipping at the same moment, the line of the nick never comes after it', async () => {
    const order = await newOrder('paid', { nick: 'Errado' })
    await race<unknown>(
      'orders',
      [order.id],
      [() => correctNick(order.number, nick('Certo')), () => markShipped(order.number)],
    )
    const shipped = 'system: Enviado no correio do jogo'
    expect([[shipped], ['system: Nick corrigido de Errado para Certo', shipped]]).toContainEqual(
      await lines(),
    )
  })

  it('the next purchase comes with the right one, unless the buyer used another since', async () => {
    const where = { userId: buyer.id, gameServerId: base.gameServer.id }
    const last = async () => (await db.select().from(lastNicks))[0]!.nick
    await db.insert(lastNicks).values({ ...where, nick: 'Errado' })
    const order = await newOrder('paid', { nick: 'Errado' })
    await correctNick(order.number, nick('Certo'))
    expect(await last()).toBe('Certo')

    await db.update(lastNicks).set({ nick: 'Novo' })
    await correctNick(order.number, nick('Outro'))
    expect(await last()).toBe('Novo')
  })

  it('works when the buyer already sent the same form with the right nick', async () => {
    const checkoutKey = crypto.randomUUID()
    const right = await newOrder('paid', { nick: 'Certo', checkoutKey })
    const wrong = await newOrder('paid', { nick: 'Errado', checkoutKey })
    expect(await correctNick(wrong.number, nick('Certo'))).toEqual({ answer: 'done' })
    expect((await read(wrong.id)).nick).toBe('Certo')
    expect(await read(right.id)).toEqual(right)
  })
})
