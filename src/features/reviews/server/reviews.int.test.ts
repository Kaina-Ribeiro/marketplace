// Integration tests of the reviews against the real Postgres: who writes, changes and hides one, through the
// answers of /api/orders/<number>/review, and what everybody reads on the item's page.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { accounts, items, orders, rateLimits, reviews, sellers, users } from '@/db/schema'
import { AccessError } from '@/features/auth/domain/access'
import type { Role, User } from '@/features/auth/domain/account'
import { DEMO_PROVIDER } from '@/features/demo/domain/demo-data'
import type { OrderStatus } from '@/features/orders/domain/order-status'
import { env } from '@/lib/env'
import {
  createCatalogBase,
  createItem,
  createKit,
  resetCatalog,
  type CatalogBase,
} from '@/test/catalog'
import { createBuyer, createOrder, orderOf } from '@/test/orders'
import type { OwnReview } from '../domain/review'
import { postReview, putReview } from './answers'
import { reviewLimit } from './limits'
import { getItemReviews, getRatings, MAX_LISTED } from './queries'
import { showReview } from './panel-actions'
import { createReview, getOrderReview, getReviewBox, setReviewVisible } from './reviews'

const { current } = vi.hoisted(() => ({ current: { user: null as User | null } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ refresh: () => {} }))
vi.mock('@/features/auth/server/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/server/session')>()),
  getCurrentUser: async () => current.user,
}))

type Order = typeof orders.$inferSelect
let base: CatalogBase
let item: typeof items.$inferSelect
let order: Order
let people: Record<'buyer' | 'seller' | 'owner' | 'stranger', User>

async function person(name: string, role: Role): Promise<User> {
  const { id } = await createBuyer(name)
  const [row] = await db.update(users).set({ role }).where(eq(users.id, id)).returning()
  return row!
}

beforeEach(async () => {
  await resetCatalog()
  await db.delete(rateLimits)
  base = await createCatalogBase()
  people = {
    buyer: await person('Rafa_OB', 'buyer'),
    seller: await person('Lumi', 'seller'),
    owner: await person('Bel', 'owner'),
    stranger: await person('Bia', 'buyer'),
  }
  await db.update(sellers).set({ userId: people.seller.id }).where(eq(sellers.id, base.seller.id))
  item = await createItem(base, { slug: 'perola', name: 'Pérola de Força' })
  order = await createOrder(people.buyer.id, item, { status: 'delivered' })
})
afterEach(() => {
  env.demoMode = false
})

type Sending = { headers?: object; number?: string }
const request = (method: string, body: unknown, headers: object = {}) =>
  new Request('http://localhost:3000/api/orders/1/review', {
    method,
    headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

function post(user: User | null, body: unknown, { headers, number }: Sending = {}) {
  current.user = user
  return postReview(request('POST', body, headers), number ?? String(order.number))
}
function put(user: User | null, body: unknown, { headers, number }: Sending = {}) {
  current.user = user
  return putReview(request('PUT', body, headers), number ?? String(order.number))
}

const reviewOf = async (response: Response) =>
  ((await response.json()) as { review: OwnReview }).review
const good = { stars: 5, comment: 'Chegou rápido.' }
/** Another delivered order of the item, with its review. */
async function reviewed(
  stars: number,
  values: Partial<Order> = {},
  of = item,
  by = people.stranger,
) {
  const { number } = await createOrder(by.id, of, { status: 'delivered', ...values })
  await createReview(by, number, { stars, comment: null })
  return number
}

describe('writing the review', () => {
  it('the buyer of a delivered order does, once, and it is of the order’s item', async () => {
    const answer = await post(people.buyer, { stars: 4, comment: ' Chegou rápido. ' })
    expect(answer.status).toBe(201)
    expect(answer.headers.get('cache-control')).toBe('no-store')
    const review = await reviewOf(answer)
    expect(review).toEqual({
      stars: 4,
      comment: 'Chegou rápido.',
      author: 'Rafa_OB',
      createdAt: expect.any(String),
      visible: true,
    })
    const [row] = await db.select().from(reviews)
    expect(row).toMatchObject({ orderId: order.id, itemId: item.id, buyerId: people.buyer.id })
  })

  it('the second one of the same order is a 409 that brings the first', async () => {
    await post(people.buyer, good)
    const again = await post(people.buyer, { stars: 1, comment: 'Outra' })
    expect(again.status).toBe(409)
    expect(await reviewOf(again)).toMatchObject(good)
    expect(await db.$count(reviews)).toBe(1)
  })

  it('two sent at the same time are one review and one 409', async () => {
    const answers = await Promise.all([post(people.buyer, good), post(people.buyer, good)])
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409])
    expect(await db.$count(reviews)).toBe(1)
  })

  it('each order of the same item has its own', async () => {
    await post(people.buyer, good)
    const other = await createOrder(people.buyer.id, item, { status: 'delivered' })
    expect((await post(people.buyer, good, { number: String(other.number) })).status).toBe(201)
  })

  it.each<OrderStatus>([
    'awaiting_payment',
    'paid',
    'paid_out_of_stock',
    'shipped',
    'expired',
    'cancelled',
  ])('not while the order is %s', async (status) => {
    const other = await createOrder(people.buyer.id, item, { status })
    const number = String(other.number)
    expect((await post(people.buyer, good, { number })).status).toBe(403)
    expect((await put(people.buyer, good, { number })).status).toBe(403)
    expect(await getReviewBox(people.buyer, other.number)).toBeNull()
    expect(await db.$count(reviews)).toBe(0)
  })

  it.each(['seller', 'owner', 'stranger'] as const)('the %s does not', async (who) => {
    expect((await post(people[who], good)).status).toBe(403)
    expect((await put(people[who], good)).status).toBe(403)
    expect(await getReviewBox(people[who], order.number)).toBeNull()
    expect(await db.$count(reviews)).toBe(0)
  })

  it('refuses a visitor, another site, another type and an order that does not exist', async () => {
    expect((await post(null, good)).status).toBe(401)
    expect(await getReviewBox(null, order.number)).toBeNull()
    const other = { 'sec-fetch-site': 'cross-site' }
    expect((await post(people.buyer, good, { headers: other })).status).toBe(403)
    expect((await put(people.buyer, good, { headers: other })).status).toBe(403)
    const plain = { 'content-type': 'text/plain' }
    expect((await post(people.buyer, good, { headers: plain })).status).toBe(415)
    for (const number of ['999999', 'abc', '-1']) {
      expect((await post(people.buyer, good, { number })).status).toBe(403)
    }
    expect(await db.$count(reviews)).toBe(0)
  })

  it('refuses what is not a review', async () => {
    for (const body of ['', '{', 'null', {}, { stars: 0 }, { stars: 6 }, { stars: 4.5 }]) {
      expect((await post(people.buyer, body)).status).toBe(400)
    }
    const long = { stars: 5, comment: 'a'.repeat(501) }
    expect((await post(people.buyer, long)).status).toBe(400)
    expect((await post(people.buyer, { stars: 5, comment: 'a'.repeat(10_000) })).status).toBe(413)
    expect(await db.$count(reviews)).toBe(0)
  })

  it('refuses too many in a row', async () => {
    const statuses: number[] = []
    for (let n = 0; n <= reviewLimit.max; n++)
      statuses.push((await post(people.buyer, good)).status)
    expect(statuses.at(-2)).toBe(409)
    expect(statuses.at(-1)).toBe(429)
    expect((await put(people.buyer, good)).status).toBe(429)
  })

  it('the database refuses stars and comments that are not a review', async () => {
    const values = { orderId: order.id, itemId: item.id, buyerId: people.buyer.id }
    for (const wrong of [{ stars: 0 }, { stars: 6 }, { stars: 5, comment: '' }]) {
      await expect(db.insert(reviews).values({ ...values, ...wrong })).rejects.toThrow()
    }
  })
})

describe('changing the review', () => {
  it('its buyer does: the date stays, and the comment can go away', async () => {
    const first = await reviewOf(await post(people.buyer, good))
    const answer = await put(people.buyer, { stars: 3, comment: '' })
    expect(answer.status).toBe(200)
    expect(await reviewOf(answer)).toEqual({ ...first, stars: 3, comment: null })
    expect((await getReviewBox(people.buyer, order.number))?.review).toMatchObject({ stars: 3 })
  })

  it('answers 404 when there is none', async () => {
    expect((await put(people.buyer, good)).status).toBe(404)
    expect(await db.$count(reviews)).toBe(0)
  })
})

describe('the box of the order’s page', () => {
  it('has the item, where the review appears and the review', async () => {
    expect(await getReviewBox(people.buyer, order.number)).toEqual({
      itemName: 'Pérola de Força',
      itemHref: '/item/perola',
      review: null,
    })
    await post(people.buyer, good)
    expect((await getReviewBox(people.buyer, order.number))?.review).toMatchObject(good)
    await db.update(items).set({ active: false })
    expect((await getReviewBox(people.buyer, order.number))?.itemHref).toBeNull()
  })
})

describe('hiding a review', () => {
  it('only the owner does; it leaves the page and the average, and comes back', async () => {
    await post(people.buyer, good)
    await reviewed(1)
    for (const [user, status] of [
      [null, 401],
      [people.buyer, 403],
      [people.seller, 403],
    ] as const) {
      const error = await setReviewVisible(user, order.number, false).catch((error) => error)
      expect(error).toBeInstanceOf(AccessError)
      expect((error as AccessError).status).toBe(status)
    }
    expect((await getRatings([item.id])).get(item.id)).toEqual({ average: 3, count: 2 })

    expect(await setReviewVisible(people.owner, order.number, false)).toBe(true)
    expect((await getRatings([item.id])).get(item.id)).toEqual({ average: 1, count: 1 })
    expect((await getItemReviews(item.id)).reviews.map((review) => review.stars)).toEqual([1])
    // Who wrote it still sees it, and changing it does not show it again.
    expect((await getReviewBox(people.buyer, order.number))?.review?.visible).toBe(false)
    expect(await reviewOf(await put(people.buyer, good))).toMatchObject({ visible: false })
    expect((await getItemReviews(item.id)).reviews).toHaveLength(1)

    expect(await setReviewVisible(people.owner, order.number, true)).toBe(true)
    expect((await getRatings([item.id])).get(item.id)?.count).toBe(2)
  })

  it('the panel shows it to the owner alone, and its switch is hers', async () => {
    expect(await getOrderReview(people.owner, order.number)).toBeNull()
    await post(people.buyer, good)
    expect(await getOrderReview(people.owner, order.number)).toEqual({ ...good, visible: true })
    for (const user of [null, people.buyer, people.seller]) {
      await expect(getOrderReview(user, order.number)).rejects.toThrow(AccessError)
      current.user = user
      await expect(showReview(order.number, false)).rejects.toThrow()
    }
    current.user = people.owner
    expect(await showReview(order.number, false)).toBe(true)
    expect(await getOrderReview(people.owner, order.number)).toEqual({ ...good, visible: false })
    expect(await showReview(order.number, true)).toBe(true)
    await expect(showReview(1.5, true)).rejects.toThrow()
    await expect(showReview(order.number, 'x' as never)).rejects.toThrow()
    expect((await getOrderReview(people.owner, order.number))?.visible).toBe(true)
  })

  it('answers false for an order without a review, and touches no other', async () => {
    await reviewed(5)
    expect(await setReviewVisible(people.owner, order.number, false)).toBe(false)
    expect((await getRatings([item.id])).get(item.id)?.count).toBe(1)
  })
})

describe('what everybody reads', () => {
  it('is the newest first, with the public name and never the e-mail or the order', async () => {
    const other = await createOrder(people.stranger.id, item, { status: 'delivered' })
    await createReview(people.stranger, other.number, { stars: 4, comment: null })
    await post(people.buyer, good)
    const { reviews: list } = await getItemReviews(item.id)
    expect(list).toEqual([
      { ...good, author: 'Rafa_OB', createdAt: expect.any(String) },
      { stars: 4, comment: null, author: 'Bia', createdAt: expect.any(String) },
    ])
  })

  it('shortens the real name a Google account brings', async () => {
    await db
      .update(users)
      .set({ name: 'Maria Clara de Souza' })
      .where(eq(users.id, people.buyer.id))
    await post(people.buyer, good)
    expect((await getItemReviews(item.id)).reviews[0]?.author).toBe('Maria Clara de Souza')
    await db
      .insert(accounts)
      .values({ userId: people.buyer.id, providerId: 'google', accountId: 'g-1' })
    expect((await getItemReviews(item.id)).reviews[0]?.author).toBe('Maria S.')
    expect((await getReviewBox(people.buyer, order.number))?.review?.author).toBe('Maria S.')
  })

  it('counts each item alone: a kit’s review is not of its pieces', async () => {
    const kit = await createKit(base, [{ id: item.id, role: 'weapon' }])
    await reviewed(5)
    await reviewed(4)
    await reviewed(4)
    await reviewed(2, { stockItemIds: [item.id] }, kit)
    const bare = await createItem(base)
    const ratings = await getRatings([item.id, kit.id, bare.id])
    expect(ratings.get(item.id)).toEqual({ average: 13 / 3, count: 3 })
    expect(ratings.get(kit.id)).toEqual({ average: 2, count: 1 })
    expect(ratings.has(bare.id)).toBe(false)
    expect(await getRatings([])).toEqual(new Map())
  })

  it('never has a made-up review of a demo order outside demo mode', async () => {
    await reviewed(1, { provider: DEMO_PROVIDER })
    await reviewed(5)
    expect((await getRatings([item.id])).get(item.id)).toEqual({ average: 5, count: 1 })
    expect((await getItemReviews(item.id)).reviews).toHaveLength(1)
    env.demoMode = true
    expect((await getRatings([item.id])).get(item.id)).toEqual({ average: 3, count: 2 })
    expect((await getItemReviews(item.id)).reviews).toHaveLength(2)
  })

  it('lists the newest ones up to a limit, and counts all of them', async () => {
    const rows = await db
      .insert(orders)
      .values(
        Array.from({ length: MAX_LISTED + 1 }, () =>
          orderOf(people.buyer.id, item, { status: 'delivered' }),
        ),
      )
      .returning({ id: orders.id })
    await db.insert(reviews).values(
      rows.map((row) => ({
        orderId: row.id,
        itemId: item.id,
        buyerId: people.buyer.id,
        stars: 5,
      })),
    )
    expect((await getItemReviews(item.id)).reviews).toHaveLength(MAX_LISTED)
    expect((await getRatings([item.id])).get(item.id)?.count).toBe(MAX_LISTED + 1)
  })
})
