// Integration tests of the race() helper: it gives slow calls time to reach the lock, and when a race
// cannot happen it fails alone, leaving no transaction and no call for the next test to run into.
import { eq, sql } from 'drizzle-orm'
import { beforeEach, expect, it } from 'vitest'
import { db } from '@/db/client'
import { items } from '@/db/schema'
import { createCatalogBase, createItem, resetCatalog } from './catalog'
import { race } from './race'

let id: number

beforeEach(async () => {
  await resetCatalog()
  id = (await createItem(await createCatalogBase())).id
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const takeOne = () =>
  db
    .update(items)
    .set({ stock: sql`${items.stock} - 1` })
    .where(eq(items.id, id))
    .returning({ stock: items.stock })

it('waits for a call that works for a while before it needs the row', async () => {
  const slow = async () => {
    await sleep(1_500)
    return takeOne()
  }
  const left = (await race('items', [id], [takeOne, slow])).flat().map(({ stock }) => stock)
  expect(left.toSorted()).toEqual([3, 4])
})

it('leaves nothing running when a call fails before it needs the row', async () => {
  let ended = false
  const late = async () => {
    await takeOne()
    await sleep(300)
    ended = true
  }
  const broken = () => Promise.reject(new Error('broken before the lock'))
  await expect(race('items', [id], [late, broken])).rejects.toThrow('broken before the lock')
  expect(ended).toBe(true)
  const { rows } = await db.execute<{ open: number }>(
    sql`SELECT count(*)::int AS open FROM pg_stat_activity
        WHERE datname = current_database() AND state LIKE 'idle in transaction%'`,
  )
  expect(rows[0]!.open).toBe(0)
})
