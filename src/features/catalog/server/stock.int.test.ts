// Integration tests of the stock's reserve and release against the real Postgres.
import { asc } from 'drizzle-orm'
import { beforeEach, expect, it } from 'vitest'
import { db } from '@/db/client'
import { items } from '@/db/schema'
import { createCatalogBase, createItem, resetCatalog, type CatalogBase } from '@/test/catalog'
import { race } from '@/test/race'
import { releaseStock, reserveStock } from './stock'

let base: CatalogBase

beforeEach(async () => {
  await resetCatalog()
  base = await createCatalogBase()
})

const item = async (stock: number) => (await createItem(base, { stock })).id
const stocks = async () =>
  (await db.select({ stock: items.stock }).from(items).orderBy(asc(items.id))).map(
    (row) => row.stock,
  )

it('takes the units of every item, and gives them back', async () => {
  const ids = [await item(3), await item(2), await item(9)]
  const reserved = ids.slice(0, 2)
  expect(await db.transaction((tx) => reserveStock(tx, reserved, 2))).toBe(true)
  expect(await stocks()).toEqual([1, 0, 9])
  await db.transaction((tx) => releaseStock(tx, reserved, 2))
  expect(await stocks()).toEqual([3, 2, 9])
})

it('takes nothing when one of the items does not have enough', async () => {
  const ids = [await item(3), await item(1)]
  expect(await db.transaction((tx) => reserveStock(tx, ids, 2))).toBe(false)
  expect(await stocks()).toEqual([3, 1])
})

it('takes nothing for an item that does not exist, an empty list or a wrong quantity', async () => {
  const id = await item(3)
  expect(await db.transaction((tx) => reserveStock(tx, [id, id + 1], 1))).toBe(false)
  expect(await db.transaction((tx) => reserveStock(tx, [], 1))).toBe(false)
  await expect(db.transaction((tx) => reserveStock(tx, [id], -1))).rejects.toThrow(RangeError)
  await expect(db.transaction((tx) => releaseStock(tx, [id], 0))).rejects.toThrow(RangeError)
  expect(await stocks()).toEqual([3])
})

it('two at the same time for the last unit: only one takes it', async () => {
  const id = await item(1)
  const reserve = () => db.transaction((tx) => reserveStock(tx, [id], 1))
  expect((await race('items', [id], [reserve, reserve])).toSorted()).toEqual([false, true])
  expect(await stocks()).toEqual([0])
})

it('never deadlocks, whatever the order of the lists', async () => {
  const [a, b, c] = [await item(1000), await item(1000), await item(1000)]
  const lists = [[a, b, c], [c, b, a], [b], [c, a], [b, a]]
  const moves = Array.from({ length: 60 }, (_, index) => {
    const ids = lists[index % lists.length]!
    return db.transaction(async (tx) => {
      expect(await reserveStock(tx, ids, 1)).toBe(true)
      await releaseStock(tx, ids.toReversed(), 1)
    })
  })
  await Promise.all(moves)
  expect(await stocks()).toEqual([1000, 1000, 1000])
})
