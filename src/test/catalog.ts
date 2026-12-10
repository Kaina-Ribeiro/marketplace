// Test helpers for the catalog tables: insert a game server, seller, category, item or kit with
// sensible defaults, and wipe the catalog between tests. Integration tests only.
import { db } from '@/db/client'
import { categories, gameServers, items, kitPieces, sellers } from '@/db/schema'
import { emptyTables } from './empty-tables'

type NewItem = typeof items.$inferInsert

let counter = 0
/** A short unique name, so rows created in one test never collide on unique columns. */
function unique(prefix: string): string {
  counter += 1
  return `${prefix}-${counter}`
}

/** Deletes every catalog row and every user (and restarts ids), leaving other tables alone. */
export async function resetCatalog(): Promise<void> {
  await emptyTables('kit_pieces', 'items', 'categories', 'sellers', 'game_servers', 'users')
}

/** Inserts a game server and returns it. */
export async function createGameServer(name = unique('game-server')) {
  const [row] = await db.insert(gameServers).values({ name, slug: name }).returning()
  return row!
}

/** Inserts a seller without a login account and returns it. */
export async function createSeller(name = 'Lumi') {
  const [row] = await db.insert(sellers).values({ name }).returning()
  return row!
}

/** Inserts a category and returns it. */
export async function createCategory(name = unique('category')) {
  const [row] = await db.insert(categories).values({ name, slug: name }).returning()
  return row!
}

/** The rows every item needs: a game server, a seller and a category. */
export async function createCatalogBase() {
  const gameServer = await createGameServer()
  const seller = await createSeller()
  const category = await createCategory()
  return { gameServer, seller, category }
}

/** What `createCatalogBase` returns; pass it to `createItem` and `createKit`. */
export type CatalogBase = Awaited<ReturnType<typeof createCatalogBase>>

/** Inserts an `item` (or a kit when `kind: 'kit'`) and returns it. */
export async function createItem(base: CatalogBase, values: Partial<NewItem> = {}) {
  const slug = values.slug ?? unique('item')
  const [row] = await db
    .insert(items)
    .values({
      gameServerId: base.gameServer.id,
      sellerId: base.seller.id,
      categoryId: base.category.id,
      name: slug,
      slug,
      quality: 'common',
      priceCents: 1000,
      stock: values.kind === 'kit' ? 0 : 5,
      ...values,
    })
    .returning()
  return row!
}

/** Inserts a kit whose pieces are the given items, in that order, and returns the kit. */
export async function createKit(
  base: CatalogBase,
  pieces: { id: number; role: 'outfit' | 'hat' | 'weapon' }[],
  values: Partial<NewItem> = {},
) {
  const kit = await createItem(base, { ...values, kind: 'kit' })
  if (pieces.length > 0) {
    await db.insert(kitPieces).values(
      pieces.map((piece, index) => ({
        kitId: kit.id,
        pieceId: piece.id,
        gameServerId: base.gameServer.id,
        role: piece.role,
        sortOrder: index,
      })),
    )
  }
  return kit
}
