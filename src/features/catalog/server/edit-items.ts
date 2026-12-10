import 'server-only'

// The panel's writes on items and kits: add, edit, and the price, the stock and "Na loja" each alone.
// Nothing is deleted: an item is hidden, and an order keeps its own copy of the name, price and photo.
// Every write of an existing item locks its row first, as a sale does (./stock.ts), so the two never mix.
import { and, eq, inArray, ne } from 'drizzle-orm'
import { db, type Transaction } from '@/db/client'
import { categories, items, kitPieces, sellers } from '@/db/schema'
import { AccessError, canEditItem, isOwner, rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { imageExists } from '@/features/media/server/images'
import {
  checkItemForm,
  checkKitForm,
  itemSlug,
  KIT_CATEGORY,
  NO_SELLER,
  stockAfter,
  UNKNOWN_CATEGORY,
  WRONG_PIECE,
  type ItemForm,
  type ItemFormErrors,
  type KitForm,
  type KitFormErrors,
} from '../domain/item-form'
import { storeChanged } from '@/lib/store-cache'

/** What comes with both forms: the key of a photo already sent (null keeps the one it has) and "Na loja". */
export type Extras = { photo: string | null; active: boolean }

/** What was saved; the address never changes after the item exists, so shared links go on working. */
export type SavedItem = { id: number; slug: string }

/** A field changed alone: what it was and what it is, to say it and to undo it. */
export type Change<Value> = { before: Value; after: Value }

/** A new item (the owner also says who sells it), or the one to edit, with the stock its page showed. */
export type ItemTarget = { id: null; sellerId?: number } | { id: number; stockSeen: number }

const LOST_PHOTO = 'Essa foto não está mais guardada. Escolha de novo.'

type ItemRow = typeof items.$inferSelect
type Kind = ItemRow['kind']

/** Who works in the panel, and the game server of everything they write. */
async function enter(user: User | null): Promise<{ person: User; gameServerId: number }> {
  const person = requireRole(user, rolesThat.usePanel)
  const gameServer = await getCurrentGameServer()
  if (!gameServer) throw new AccessError(403)
  return { person, gameServerId: gameServer.id }
}

/**
 * The item with its row locked until the transaction ends. A kit's pieces change together with its price, so
 * its edit asks for the stronger lock, which waits for the sales that are reading the kit (create-order.ts). An AccessError for someone else's item, and the
 * same for one that does not exist, is of another game server or of another kind.
 */
async function lockItem(
  tx: Transaction,
  { person, gameServerId }: { person: User; gameServerId: number },
  id: number,
  kind?: Kind,
  lock: 'no key update' | 'update' = 'no key update',
): Promise<ItemRow> {
  const [row] = await tx
    .select({ item: items, sellerUserId: sellers.userId })
    .from(items)
    .innerJoin(sellers, eq(sellers.id, items.sellerId))
    .where(and(eq(items.id, id), eq(items.gameServerId, gameServerId)))
    .for(lock, { of: items })
  if (!row || !canEditItem(person, row) || (kind && row.item.kind !== kind)) {
    throw new AccessError(403)
  }
  return row.item
}

/** Inserts with the address made of the name, or with "-2", "-3"… when the game server already has it. */
async function insertItem(
  tx: Transaction,
  values: Omit<typeof items.$inferInsert, 'slug'>,
): Promise<SavedItem> {
  const slug = itemSlug(values.name)
  for (let copy = 1; ; copy += 1) {
    const [row] = await tx
      .insert(items)
      .values({ ...values, slug: copy === 1 ? slug : `${slug}-${copy}` })
      .onConflictDoNothing({ target: [items.gameServerId, items.slug] })
      .returning({ id: items.id, slug: items.slug })
    if (row) return row
  }
}

/** Who sells an item added now: the person's own profile, or the one the owner chose. Null: not chosen. */
async function sellerOfNewItem(
  tx: Transaction,
  person: User,
  chosen: number | undefined,
): Promise<number | null> {
  const active = await tx
    .select({ id: sellers.id, userId: sellers.userId })
    .from(sellers)
    .where(eq(sellers.active, true))
  if (isOwner(person)) {
    if (chosen === undefined) return active.length === 1 ? active[0]!.id : null
    return active.find((seller) => seller.id === chosen)?.id ?? null
  }
  const own = active.find((seller) => seller.userId === person.id)
  if (!own) throw new AccessError(403)
  return own.id
}

/** Adds an item or saves the edit of one; with something wrong, writes nothing and says what. */
export async function saveItem(
  user: User | null,
  target: ItemTarget,
  form: ItemForm,
  { photo, active }: Extras,
): Promise<SavedItem | { errors: ItemFormErrors }> {
  const place = await enter(user)
  const checked = checkItemForm(form)
  if ('errors' in checked) return checked
  if (photo !== null && !(await imageExists(photo))) return { errors: { photo: LOST_PHOTO } }
  const { category: categorySlug, stock, ...values } = checked.values

  const result = await db.transaction(async (tx) => {
    const item = target.id === null ? null : await lockItem(tx, place, target.id, 'item')
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.slug, categorySlug), ne(categories.slug, KIT_CATEGORY)))
    if (!category) return { errors: { category: UNKNOWN_CATEGORY } }
    const fields = { ...values, categoryId: category.id, active, ...(photo && { imageKey: photo }) }

    if (target.id === null) {
      const sellerId = await sellerOfNewItem(tx, place.person, target.sellerId)
      if (sellerId === null) return { errors: { seller: NO_SELLER } }
      return insertItem(tx, { ...fields, stock, gameServerId: place.gameServerId, sellerId })
    }
    const edit = { seen: target.stockSeen, wanted: stock, current: item!.stock }
    await tx
      .update(items)
      .set({ ...fields, stock: stockAfter(edit) })
      .where(eq(items.id, item!.id))
    return { id: item!.id, slug: item!.slug }
  })
  storeChanged()
  return result
}

/**
 * Adds a kit (`id` null) or saves the edit of one. It is sold by who sells its pieces, which are all of one
 * seller; it has no stock of its own.
 */
export async function saveKit(
  user: User | null,
  id: number | null,
  form: KitForm,
  { photo, active }: Extras,
): Promise<SavedItem | { errors: KitFormErrors }> {
  const place = await enter(user)
  const checked = checkKitForm(form)
  if ('errors' in checked) return checked
  if (photo !== null && !(await imageExists(photo))) return { errors: { photo: LOST_PHOTO } }
  const { pieces, ...values } = checked.values

  const result = await db.transaction(async (tx) => {
    const kit = id === null ? null : await lockItem(tx, place, id, 'kit', 'update')
    const found = await tx
      .select({ sellerId: items.sellerId, sellerUserId: sellers.userId })
      .from(items)
      .innerJoin(sellers, eq(sellers.id, items.sellerId))
      .where(
        and(
          inArray(
            items.id,
            pieces.map((piece) => piece.itemId),
          ),
          eq(items.gameServerId, place.gameServerId),
          eq(items.kind, 'item'),
          // Whoever stopped selling adds nothing new.
          kit ? undefined : eq(sellers.active, true),
        ),
      )
    const sellerId = kit?.sellerId ?? found[0]?.sellerId
    const fits = found.every(
      (piece) => piece.sellerId === sellerId && canEditItem(place.person, piece),
    )
    if (sellerId === undefined || found.length < pieces.length || !fits) {
      return { errors: { pieces: WRONG_PIECE } }
    }

    const fields = { ...values, active, ...(photo && { imageKey: photo }) }
    let saved: SavedItem
    if (kit) {
      await tx.update(items).set(fields).where(eq(items.id, kit.id))
      await tx.delete(kitPieces).where(eq(kitPieces.kitId, kit.id))
      saved = { id: kit.id, slug: kit.slug }
    } else {
      const [category] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, KIT_CATEGORY))
      if (!category) throw new Error(`There is no "${KIT_CATEGORY}" category for the kit.`)
      saved = await insertItem(tx, {
        ...fields,
        kind: 'kit',
        gameServerId: place.gameServerId,
        sellerId,
        categoryId: category.id,
        attributes: [{ label: 'Tipo', value: 'Kit' }],
      })
    }
    await tx.insert(kitPieces).values(
      pieces.map(({ role, itemId }, sortOrder) => ({
        kitId: saved.id,
        pieceId: itemId,
        gameServerId: place.gameServerId,
        role,
        sortOrder,
      })),
    )
    return saved
  })
  storeChanged()
  return result
}

/** Changes one column of an item with its row locked, and says what it was and what it is. */
async function change<Column extends 'priceCents' | 'stock' | 'active'>(
  user: User | null,
  id: number,
  column: Column,
  next: (current: ItemRow[Column]) => ItemRow[Column],
  kind?: Kind,
): Promise<Change<ItemRow[Column]>> {
  const place = await enter(user)
  const result = await db.transaction(async (tx) => {
    const before = (await lockItem(tx, place, id, kind))[column]
    const after = next(before)
    if (after !== before)
      await tx
        .update(items)
        .set({ [column]: after })
        .where(eq(items.id, id))
    return { before, after }
  })
  storeChanged()
  return result
}

/** The price of an item or kit. Orders already made keep theirs. */
export const changePrice = (user: User | null, id: number, priceCents: number) =>
  change(user, id, 'priceCents', () => priceCents)

/**
 * The stock of an item: the difference between what the person saw and what they want goes on top of the
 * stock of now (`stockAfter`), so a sale in between stays sold. To undo, see `after` and want `before`.
 */
export const changeStock = (
  user: User | null,
  id: number,
  { seen, wanted }: { seen: number; wanted: number },
) => change(user, id, 'stock', (current) => stockAfter({ seen, wanted, current }), 'item')

/** "Na loja" or "Escondido". A hidden piece is still sold inside its kits. */
export const showInStore = (user: User | null, id: number, active: boolean) =>
  change(user, id, 'active', () => active)
