// Integration tests for `pnpm seed` against the real Postgres and the local image storage: what
// an empty database holds after the seed, and that a second run changes nothing.
import { verifyPassword } from 'better-auth/crypto'
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import {
  accounts,
  categories,
  gameServers,
  items,
  kitPieces,
  messages,
  orders,
  reviews,
  sellers,
  settings,
  users,
} from '@/db/schema'
import { findItemBySlug } from '@/features/catalog/server/queries'
import { expireOrders } from '@/features/orders/server/expire'
import { cancelOrder } from '@/features/orders/server/manage'
import { transitionOrder } from '@/features/orders/server/transition'
import { createReview } from '@/features/reviews/server/reviews'
import { getItemReviews } from '@/features/reviews/server/queries'
import { agoText } from '@/lib/dates'
import { env } from '@/lib/env'
import { resetCatalog } from '@/test/catalog'
import { createOrder } from '@/test/orders'
import { demoGameServer, demoKit, demoOrders, demoSettings } from '../domain/demo-data'
import { demoReviewers, demoReviews } from '../domain/demo-reviews'
import { seedDemo } from './seed'

const reviewerEmails = demoReviewers.map((reviewer) => reviewer.email)

/** Row count of every table the seed writes. */
async function counts() {
  const tables = {
    gameServers,
    sellers,
    categories,
    items,
    kitPieces,
    settings,
    users,
    orders,
    messages,
    reviews,
  }
  const result: Record<string, number> = {}
  for (const [name, table] of Object.entries(tables)) {
    const [row] = await db.select({ n: sql<number>`count(*)::integer` }).from(table)
    result[name] = row!.n
  }
  return result
}

/** Image keys of every item and category, by slug. */
async function imageKeys() {
  const itemRows = await db
    .select({ slug: items.slug, key: items.imageKey })
    .from(items)
    .orderBy(items.slug)
  const categoryRows = await db
    .select({ slug: categories.slug, key: categories.icon })
    .from(categories)
    .orderBy(categories.slug)
  return { items: itemRows, categories: categoryRows }
}

async function demoGameServerId(): Promise<number> {
  const [row] = await db
    .select({ id: gameServers.id })
    .from(gameServers)
    .where(eq(gameServers.slug, demoGameServer.slug))
  return row!.id
}

beforeAll(async () => {
  // A bucket no other test creates: a fresh staging has no bucket, so the seed must make it (CI
  // starts with empty storage, so there this proves it every run).
  env.storage.bucket = `${env.storage.bucket}-seed`
  await resetCatalog()
  await db.delete(settings)
  await seedDemo()
}, 60_000)

afterAll(async () => {
  // Loaded here because it reads the bucket's name, set above.
  const { deleteTestBucket } = await import('@/test/storage')
  await deleteTestBucket()
})

describe('seedDemo on an empty database', () => {
  it('writes the game server, Lumi, 10 categories and the accounts', async () => {
    expect(await counts()).toEqual({
      gameServers: 1,
      sellers: 1,
      categories: 10,
      items: 26,
      kitPieces: 3,
      settings: 1,
      users: 3 + demoReviewers.length,
      orders: 4 + demoReviews.length,
      messages: 16,
      reviews: demoReviews.length,
    })
    const [gameServer] = await db.select().from(gameServers)
    expect(gameServer).toMatchObject({ name: 'Orbelia Clássico', active: true })

    const [lumi] = await db
      .select({ seller: sellers.name, email: users.email, role: users.role })
      .from(sellers)
      .innerJoin(users, eq(users.id, sellers.userId))
    expect(lumi).toEqual({ seller: 'Lumi', email: 'lumi@marketplace.test', role: 'seller' })

    const accounts = await db
      .select({ email: users.email, role: users.role, verified: users.emailVerified })
      .from(users)
      .where(notInArray(users.email, reviewerEmails))
      .orderBy(users.email)
    expect(accounts).toEqual([
      { email: 'comprador@marketplace.test', role: 'buyer', verified: true },
      { email: 'dona@marketplace.test', role: 'owner', verified: true },
      { email: 'lumi@marketplace.test', role: 'seller', verified: true },
    ])
  })

  it('gives an icon to the 9 prototype categories, not to "Roupas"', async () => {
    const rows = await db.select().from(categories).orderBy(categories.sortOrder)
    expect(rows.map((row) => row.name)).toEqual([
      'Cristais',
      'Pérolas',
      'Pets',
      'Figuras',
      'Armas',
      'Pedras',
      'Evolução',
      'Cartas',
      'Kits',
      'Roupas',
    ])
    expect(rows.filter((row) => row.icon !== null)).toHaveLength(9)
    expect(rows.at(-1)!.icon).toBeNull()
  })

  it('lists 23 active items and the kit, and hides the Roupa and the Chapéu', async () => {
    const rows = await db
      .select({ kind: items.kind, active: items.active, n: sql<number>`count(*)::integer` })
      .from(items)
      .groupBy(items.kind, items.active)
      .orderBy(items.kind, items.active)
    expect(rows).toEqual([
      { kind: 'item', active: false, n: 2 },
      { kind: 'item', active: true, n: 23 },
      { kind: 'kit', active: true, n: 1 },
    ])
    const withoutImage = await db
      .select({ slug: items.slug })
      .from(items)
      .where(sql`${items.imageKey} IS NULL`)
      .orderBy(items.slug)
    expect(withoutImage.map((row) => row.slug)).toEqual([
      'chapeu-ronin-feminino',
      'roupa-ronin-feminino',
    ])
  })

  it('makes the kit cost R$ 69,99, R$ 90,00 apart, with 1 left', async () => {
    const kit = await findItemBySlug(await demoGameServerId(), demoKit.slug)
    expect(kit).toMatchObject({
      kind: 'kit',
      priceCents: 6999,
      availableStock: 1,
      separatePriceCents: 9000,
    })
    expect(kit!.pieces.map((piece) => [piece.role, piece.slug])).toEqual([
      ['outfit', 'roupa-ronin-feminino'],
      ['hat', 'chapeu-ronin-feminino'],
      ['weapon', 'super-faca-do-ronin'],
    ])
  })

  it('stores the agreed store values in the one settings row', async () => {
    const rows = await db.select().from(settings)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 1, ...demoSettings })
  })
})

describe('seedDemo run again', () => {
  it('changes no row count and keeps every image key', async () => {
    const before = { counts: await counts(), images: await imageKeys() }
    await seedDemo()
    expect(await counts()).toEqual(before.counts)
    expect(await imageKeys()).toEqual(before.images)
  }, 60_000)

  it('restores the demo values over changed rows', async () => {
    await db.update(items).set({ stock: 0 }).where(eq(items.slug, 'super-faca-do-ronin'))
    const gameServerId = await demoGameServerId()
    // Selling the Super Faca alone leaves the kit sold out.
    expect(await findItemBySlug(gameServerId, demoKit.slug)).toMatchObject({ availableStock: 0 })

    await seedDemo()
    expect(await findItemBySlug(gameServerId, demoKit.slug)).toMatchObject({ availableStock: 1 })
  }, 60_000)

  it('leaves out of the stock what an unpaid order holds, so its expiry invents nothing', async () => {
    const pearl = eq(items.slug, 'perola-de-forca-nivel-4')
    const [item] = await db.select().from(items).where(pearl)
    const [buyer] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'comprador@marketplace.test'))
    const unpaid = await createOrder(buyer!.id, item!, {
      quantity: 2,
      expiresAt: new Date(Date.now() - 1000),
    })
    const stock = async () => (await db.select().from(items).where(pearl))[0]!.stock

    await seedDemo()
    expect(await stock()).toBe(item!.stock - 2)
    await expireOrders()
    expect(await stock()).toBe(item!.stock)
    await db.delete(messages).where(eq(messages.orderId, unpaid.id))
    await db.delete(orders).where(eq(orders.id, unpaid.id))
  }, 60_000)
})

describe('the demo orders', () => {
  const list = () =>
    db
      .select({ order: orders, buyer: users.email })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.buyerId))
      .where(notInArray(users.email, reviewerEmails))
      .orderBy(orders.id)
  const chat = async (orderId: number) =>
    (
      await db.select().from(messages).where(eq(messages.orderId, orderId)).orderBy(messages.id)
    ).map((message) => `${message.author}: ${message.text}`)

  it('are the purchases of the demo buyer, one in each state the screens draw', async () => {
    const rows = await list()
    expect(
      rows.map(({ order }) => [order.itemName, order.quantity, order.totalCents, order.status]),
    ).toEqual([
      ['Kit Ronin Feminino Completo', 1, 6999, 'delivered'],
      ['Cristais, pacote com 1.000', 5, 3000, 'delivered'],
      ['Pedra de fortalecimento nível 5', 10, 2500, 'paid'],
      ['Pérola de Força nível 4', 1, 1800, 'shipped'],
    ])
    expect(rows.every((row) => row.buyer === 'comprador@marketplace.test')).toBe(true)
    expect(rows[0]!.order.stockItemIds).toHaveLength(3)
    expect(await chat(rows[3]!.order.id)).toEqual([
      'system: Pix aprovado',
      'seller: Pix aprovado! Enviando no correio agora.',
      'system: Enviado no correio do jogo',
      'seller: Pronto, já está no correio. Confere aí?',
    ])
  })

  it('take no stock and no number out of the sequence of real orders', async () => {
    const [pearl] = await db.select().from(items).where(eq(items.slug, 'perola-de-forca-nivel-4'))
    expect(pearl!.stock).toBe(3)
    const numbers = (await list()).map(({ order }) => order.number)
    // The orders of the demo reviews come first.
    const first = 1001 + demoReviews.length
    expect(numbers).toEqual([first, first + 1, first + 2, first + 3])
    const [buyer] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'comprador@marketplace.test'))
    const before = await createOrder(buyer!.id, pearl!, { status: 'paid' })
    await seedDemo()
    const after = await createOrder(buyer!.id, pearl!, { status: 'paid' })
    expect(after.number).toBe(before.number + 1)
    await db.delete(orders).where(inArray(orders.id, [before.id, after.id]))
    expect((await list()).map(({ order }) => order.number)).toEqual(numbers)
  }, 60_000)

  it('go back to their state, dates and chat when the seed runs again', async () => {
    const [shipped] = await db.select().from(orders).where(eq(orders.status, 'shipped'))
    const before = await chat(shipped!.id)
    expect(await transitionOrder(shipped!.id, 'shipped', 'delivered')).toBe(true)
    expect(await chat(shipped!.id)).toHaveLength(before.length + 1)

    await seedDemo()
    const [again] = await db.select().from(orders).where(eq(orders.id, shipped!.id))
    expect(again).toMatchObject({ status: 'shipped', deliveredAt: null, number: shipped!.number })
    expect(again!.shippedAt!.getTime()).toBeGreaterThan(Date.now() - 60 * 60_000)
    expect(await chat(shipped!.id)).toEqual(before)
    expect(await list()).toHaveLength(demoOrders.length)
  }, 60_000)

  it('come back from a cancelled and refunded one', async () => {
    const [paid] = await db.select().from(orders).where(eq(orders.status, 'paid'))
    const [owner] = await db.select().from(users).where(eq(users.role, 'owner'))
    expect(await cancelOrder({ ...owner!, role: 'owner' }, paid!.number, 'paid', true)).toBe('done')
    await seedDemo()
    const [again] = await db.select().from(orders).where(eq(orders.id, paid!.id))
    expect(again).toMatchObject({ status: 'paid', refundedAt: null, refundedBy: null })
  }, 60_000)

  it('leave the orders of other people alone', async () => {
    const [item] = await db.select().from(items).where(eq(items.slug, 'perola-de-forca-nivel-4'))
    const [seller] = await db.select().from(users).where(eq(users.email, 'lumi@marketplace.test'))
    const other = await createOrder(seller!.id, item!, {
      status: 'shipped',
      checkoutKey: demoOrders[0]!.checkoutKey,
    })
    await seedDemo()
    const [row] = await db.select().from(orders).where(eq(orders.id, other.id))
    expect(row).toEqual(other)
    await db.delete(orders).where(eq(orders.id, other.id))
  }, 60_000)
})

describe('the demo reviews', () => {
  const pearl = async () => {
    const [item] = await db.select().from(items).where(eq(items.slug, 'perola-de-forca-nivel-4'))
    return item!
  }
  afterEach(() => {
    env.demoMode = false
  })

  it('are the ones of the typed list, and only demo mode shows them', async () => {
    const { id } = await pearl()
    expect((await getItemReviews(id)).reviews).toEqual([])
    env.demoMode = true
    const { reviews: list, now } = await getItemReviews(id)
    expect(list).toHaveLength(21)
    expect(list.slice(0, 3).map((one) => [one.author, agoText(one.createdAt, now)])).toEqual([
      ['Ana_Lua', 'há 2 dias'],
      ['Lu.Neves', 'há 5 dias'],
      ['CaioFenix', 'há 1 semana'],
    ])
  })

  it('are put back by another run, with the one of the demo buyer gone', async () => {
    const [buyer] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'comprador@marketplace.test'))
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.buyerId, buyer!.id), eq(orders.status, 'delivered')))
    await createReview(buyer!, order!.number, { stars: 1, comment: null })
    await db.update(reviews).set({ visible: false })
    const before = await counts()

    await seedDemo()
    expect(await counts()).toEqual({ ...before, reviews: demoReviews.length })
    expect(await db.$count(reviews, eq(reviews.visible, false))).toBe(0)
  }, 60_000)
})

describe('the password of the demo accounts (DEMO_PASSWORD)', () => {
  const initial = env.auth.demoPassword
  afterEach(() => {
    env.auth.demoPassword = initial
  })

  /** The three password logins in the database, by e-mail. */
  const logins = () =>
    db
      .select({ email: users.email, provider: accounts.providerId, hash: accounts.password })
      .from(accounts)
      .innerJoin(users, eq(users.id, accounts.userId))
      .orderBy(users.email)

  it('is stored as a hash on the three accounts, and replaced when it changes', async () => {
    for (const password of ['first-password', 'second-password']) {
      env.auth.demoPassword = password
      await seedDemo()
      const rows = await logins()
      expect(rows.map((row) => [row.email, row.provider])).toEqual([
        ['comprador@marketplace.test', 'credential'],
        ['dona@marketplace.test', 'credential'],
        ['lumi@marketplace.test', 'credential'],
      ])
      for (const { hash } of rows) {
        expect(hash).not.toContain(password)
        expect(await verifyPassword({ hash: hash!, password })).toBe(true)
      }
      expect(new Set(rows.map((row) => row.hash)).size).toBe(3)
    }
  }, 60_000)

  it('leaves no password login when the variable is not set', async () => {
    env.auth.demoPassword = null
    await seedDemo()
    expect(await logins()).toEqual([])
  }, 60_000)
})
