import 'server-only'

// The only writes of `items.stock` by a sale. Both work on a list of items with stock of their own
// (one item, or a kit's pieces) and inside the caller's transaction, so the stock and the order
// change together. Both lock the rows in id order before writing: two purchases that share a piece
// wait for each other, and never each for the other.
import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm'
import type { Transaction } from '@/db/client'
import { items, kitPieces } from '@/db/schema'

/**
 * The items whose stock one unit of this item or kit takes: the item itself, or the kit's pieces
 * (none for a kit without pieces). An order keeps this list in `stockItemIds`.
 */
export async function stockItemIdsOf(
  tx: Transaction,
  item: { id: number; kind: 'item' | 'kit' },
): Promise<number[]> {
  if (item.kind === 'item') return [item.id]
  const pieces = await tx
    .select({ id: kitPieces.pieceId })
    .from(kitPieces)
    .where(eq(kitPieces.kitId, item.id))
    .orderBy(asc(kitPieces.pieceId))
  return pieces.map((piece) => piece.id)
}

/** The stock of these items, with their rows locked until the transaction ends. */
async function lockStock(tx: Transaction, itemIds: readonly number[]): Promise<number[]> {
  const rows = await tx
    .select({ stock: items.stock })
    .from(items)
    .where(inArray(items.id, [...itemIds]))
    .orderBy(asc(items.id))
    .for('no key update')
  return rows.map((row) => row.stock)
}

/** A negative quantity would turn one operation into the other. */
function assertQuantity(quantity: number): void {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError(`The quantity must be a whole number from 1 up; got ${quantity}`)
  }
}

/**
 * Takes `quantity` units of every item in the list. `false`, with nothing taken, when one of them
 * has fewer units, does not exist, or the list is empty.
 */
export async function reserveStock(
  tx: Transaction,
  itemIds: readonly number[],
  quantity: number,
): Promise<boolean> {
  assertQuantity(quantity)
  if (itemIds.length === 0) return false
  const stocks = await lockStock(tx, itemIds)
  if (stocks.length < itemIds.length || stocks.some((stock) => stock < quantity)) return false
  const taken = await tx
    .update(items)
    .set({ stock: sql`${items.stock} - ${quantity}` })
    .where(and(inArray(items.id, [...itemIds]), gte(items.stock, quantity)))
    .returning({ id: items.id })
  // The rows are locked, so this never happens; if it did, part of a kit would be taken.
  if (taken.length !== itemIds.length) throw new Error('The stock changed under its own lock.')
  return true
}

/** Gives back `quantity` units of every item in the list: an order's `stockItemIds`. */
export async function releaseStock(
  tx: Transaction,
  itemIds: readonly number[],
  quantity: number,
): Promise<void> {
  assertQuantity(quantity)
  await lockStock(tx, itemIds)
  await tx
    .update(items)
    .set({ stock: sql`${items.stock} + ${quantity}` })
    .where(inArray(items.id, [...itemIds]))
}
