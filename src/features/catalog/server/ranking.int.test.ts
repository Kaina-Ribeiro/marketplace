// Integration tests of the owner's best sellers against the real Postgres: the order, adding, removing, and
// that the list is always a whole one.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/client'
import { items } from '@/db/schema'
import type { User } from '@/features/auth/domain/account'
import { createGameServer, createItem } from '@/test/catalog'
import { createShop, statusOf, type Shop } from '@/test/panel'
import { race } from '@/test/race'
import { redirectOf } from '@/test/request'
import { rankingOf } from '../domain/panel-items'
import { getHomeRanking } from './home'
import { updateRanking } from './panel-actions'
import { getPanelItems } from './panel-items'
import { saveRanking } from './ranking'
import { renewsKeptPages } from '@/test/kept-pages'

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

let shop: Shop
/** Ten items: nine of Lumi, and the last one of Lia. */
let ids: number[]
beforeEach(async () => {
  shop = await createShop()
  ids = []
  for (let index = 0; index < 10; index += 1) {
    ids.push((await createItem(index < 9 ? shop.base : shop.ofLia, { stock: 3 })).id)
  }
  current.user = shop.bel
  refreshed.mockClear()
})

const ranking = async () => rankingOf(await getPanelItems(shop.bel)).ranked.map((item) => item.id)
const pick = (...places: number[]) => places.map((place) => ids[place]!)

describe('the list', () => {
  it('is added to, moved and removed from, whole each time, and undone with the answer', async () => {
    expect(await updateRanking(pick(2, 0, 9))).toEqual({ before: [], after: pick(2, 0, 9) })
    expect(await ranking()).toEqual(pick(2, 0, 9))
    expect(refreshed).toHaveBeenCalledOnce()

    const moved = await updateRanking(pick(0, 2, 5))
    expect(moved).toEqual({ before: pick(2, 0, 9), after: pick(0, 2, 5) })
    expect(await ranking()).toEqual(pick(0, 2, 5))

    await updateRanking(moved.before)
    expect(await ranking()).toEqual(pick(2, 0, 9))
    await updateRanking([])
    expect(await ranking()).toEqual([])
  })

  it("renews the store's kept pages, where the home shows it", async () => {
    expect(await renewsKeptPages(() => saveRanking(shop.bel, pick(4, 3, 1)))).toBe(true)
  })

  it('is what the home shows, with no place left empty by an item that is not on sale', async () => {
    await saveRanking(shop.bel, pick(4, 3, 1))
    await db.update(items).set({ active: false }).where(eq(items.id, ids[3]!))
    const { entries } = await getHomeRanking(shop.base.gameServer.id)
    expect(entries.map((entry) => [entry.position, entry.id])).toEqual([
      [1, ids[4]],
      [2, ids[1]],
    ])
    expect(await ranking()).toEqual(pick(4, 3, 1))
  })

  it('leaves the other items, and the other game servers, alone', async () => {
    const other = await createItem(
      { ...shop.base, gameServer: await createGameServer('outro') },
      { rankingPosition: 1 },
    )
    await saveRanking(shop.bel, pick(0))
    expect(await statusOf(saveRanking(shop.bel, [other.id]))).toBe(403)
    const rows = await db.select().from(items).where(eq(items.id, other.id))
    expect(rows).toMatchObject([{ rankingPosition: 1 }])
    expect(await ranking()).toEqual(pick(0))
  })

  it('refuses what the page never sends, and stays as it was', async () => {
    await saveRanking(shop.bel, pick(0, 1))
    for (const wrong of [pick(0, 0), pick(0, 1, 2, 3, 4, 5, 6, 7, 8), [0], [1.5], [2 ** 31], 'x']) {
      await expect(updateRanking(wrong as number[]), String(wrong)).rejects.toThrow()
    }
    expect(await statusOf(saveRanking(shop.bel, [...pick(0), 999_999]))).toBe(403)
    expect(await ranking()).toEqual(pick(0, 1))
  })

  it('two at the same time leave one of them, never a mix', async () => {
    for (const lists of [
      [pick(0, 1, 2), pick(2, 1, 0)],
      [pick(3, 4), pick(5, 6)],
    ] as const) {
      await saveRanking(shop.bel, [])
      await race(
        'game_servers',
        [shop.base.gameServer.id],
        lists.map((list) => () => saveRanking(shop.bel, list)),
      )
      expect(lists).toContainEqual(await ranking())
    }
  })
})

it('is for the owner only', async () => {
  for (const [user, status] of [
    [null, 401],
    [shop.lumi, 403],
    [shop.rafa, 403],
  ] as const) {
    expect(await statusOf(saveRanking(user, pick(0)))).toBe(status)
    current.user = user
    if (user) await expect(updateRanking(pick(0))).rejects.toThrow()
    else expect(await redirectOf(updateRanking(pick(0)))).toBe('/entrar?voltar=%2Fpainel')
  }
  expect(await ranking()).toEqual([])
})
