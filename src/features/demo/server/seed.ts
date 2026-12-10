import 'server-only'

// Writes the demo data of ../domain/demo-data.ts (`pnpm seed`). Every row is an upsert on its
// natural key, so running it again restores the demo values and never adds a row; the demo buyer's
// orders are found by their key (./demo-orders.ts). Images go through saveImage(), and only for rows
// that have none yet: a second run uploads nothing.
// Refuses to run in production. Runs from `pnpm seed` and, on staging, when the server boots with
// SEED_ON_BOOT=1 (src/instrumentation-node.ts).
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { and, eq, notInArray, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  categories,
  gameServers,
  items,
  kitPieces,
  orders,
  sellers,
  settings,
  users,
} from '@/db/schema'
import { ensureImageBucket, saveImage } from '@/features/media/server/images'
import { env } from '@/lib/env'
import {
  assertCanSeed,
  demoBuyer,
  demoCategories,
  demoGameServer,
  demoItems,
  demoKit,
  demoOrders,
  demoSeller,
  demoSettings,
  demoUsers,
  type DemoImage,
  type DemoItem,
} from '../domain/demo-data'
import { lockDemoOrders, saveDemoOrders, type SeededItem } from './demo-orders'
import { saveDemoPasswords } from './demo-passwords'
import { saveDemoReviews } from './demo-reviews'

/**
 * The prototype's item art (`/_blob/<id>` in the artboards). Resolved from the working directory:
 * the repository root for `pnpm seed` and the tests, and the standalone server's folder in the
 * Docker image, where scripts/copy-standalone-assets.mjs copies it to the same relative path.
 */
const imageFolder = path.join(process.cwd(), 'assets', 'demo')

/** What one run wrote, for the command's output. */
export type SeedSummary = {
  categories: number
  items: number
  kits: number
  users: number
  orders: number
  reviews: number
}

/** Uploads each prototype image at most once per run and returns its storage key. */
function imageUploader() {
  const uploads = new Map<DemoImage, Promise<string>>()
  return (image: DemoImage): Promise<string> => {
    let upload = uploads.get(image)
    if (!upload) {
      upload = readFile(path.join(imageFolder, image)).then(async (file) => {
        const saved = await saveImage(file)
        return saved.key
      })
      uploads.set(image, upload)
    }
    return upload
  }
}

/** Image keys already stored, by slug: category icons, and items of the demo game server. */
async function storedImageKeys() {
  const categoryRows = await db
    .select({ slug: categories.slug, key: categories.icon })
    .from(categories)
  const itemRows = await db
    .select({ slug: items.slug, key: items.imageKey })
    .from(items)
    .innerJoin(gameServers, eq(gameServers.id, items.gameServerId))
    .where(eq(gameServers.slug, demoGameServer.slug))
  const bySlug = (rows: { slug: string; key: string | null }[]) =>
    new Map(rows.map((row) => [row.slug, row.key]))
  return { categories: bySlug(categoryRows), items: bySlug(itemRows) }
}

/** The image key a row should get: the one it has, or a new upload of its demo image. */
async function keyFor(
  stored: Map<string, string | null>,
  slug: string,
  image: DemoImage | null,
  upload: (image: DemoImage) => Promise<string>,
): Promise<string | null> {
  const current = stored.get(slug)
  if (current) return current
  return image ? upload(image) : null
}

/** Keeps the image a row already has; sets the new one only where it had none. */
const keepImage = (column: 'icon' | 'image_key', table: 'categories' | 'items') =>
  sql.raw(`coalesce("${table}"."${column}", excluded."${column}")`)

/** Writes the demo data. Safe to run again; throws when APP_ENV is production. */
export async function seedDemo(): Promise<SeedSummary> {
  assertCanSeed(env.appEnv)
  await ensureImageBucket()

  // Upload first, outside the transaction: a storage call must not hold database locks.
  const stored = await storedImageKeys()
  const upload = imageUploader()
  const categoryIcons = await Promise.all(
    demoCategories.map((category) =>
      keyFor(stored.categories, category.slug, category.icon, upload),
    ),
  )
  const itemImages = await Promise.all(
    [...demoItems, demoKit].map((item) => keyFor(stored.items, item.slug, item.image, upload)),
  )

  return db.transaction(async (tx) => {
    const [gameServer] = await tx
      .insert(gameServers)
      .values({ ...demoGameServer, active: true })
      .onConflictDoUpdate({
        target: gameServers.slug,
        set: { name: demoGameServer.name, active: true },
      })
      .returning({ id: gameServers.id })

    const accounts = await tx
      .insert(users)
      // Verified, as with Discord and Google: the owner's panel shows no other buyer's address.
      .values(demoUsers.map((user) => ({ ...user, emailVerified: true })))
      .onConflictDoUpdate({
        target: users.email,
        set: { name: sql`excluded.name`, role: sql`excluded.role`, emailVerified: true },
      })
      .returning({ id: users.id, email: users.email })
    await saveDemoPasswords(
      tx,
      accounts.map((account) => account.id),
      env.auth.demoPassword,
    )
    const accountId = (email: string) => accounts.find((account) => account.email === email)!.id
    const sellerUserId = accountId(demoSeller.userEmail)
    const buyer = { id: accountId(demoBuyer.email), nick: demoBuyer.nick }
    const existingOrders = await lockDemoOrders(tx, buyer.id)

    const [seller] = await tx
      .insert(sellers)
      .values({ name: demoSeller.name, userId: sellerUserId, active: true })
      .onConflictDoUpdate({
        target: sellers.userId,
        set: { name: demoSeller.name, active: true },
      })
      .returning({ id: sellers.id })

    const categoryRows = await tx
      .insert(categories)
      .values(
        demoCategories.map((category, index) => ({
          slug: category.slug,
          name: category.name,
          icon: categoryIcons[index],
          sortOrder: index + 1,
        })),
      )
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: sql`excluded.name`,
          sortOrder: sql`excluded.sort_order`,
          icon: keepImage('icon', 'categories'),
        },
      })
      .returning({ id: categories.id, slug: categories.slug })
    const categoryId = new Map(categoryRows.map((row) => [row.slug, row.id]))

    const row = (item: Omit<DemoItem, 'stock'>, imageKey: string | null) => ({
      gameServerId: gameServer!.id,
      sellerId: seller!.id,
      categoryId: categoryId.get(item.categorySlug)!,
      name: item.name,
      slug: item.slug,
      quality: item.quality,
      level: item.level,
      attributes: item.attributes,
      saleUnit: item.saleUnit,
      priceCents: item.priceCents,
      imageKey,
      active: item.active,
      rankingPosition: item.rankingPosition,
    })
    const updateItem = {
      kind: sql`excluded.kind`,
      sellerId: sql`excluded.seller_id`,
      categoryId: sql`excluded.category_id`,
      name: sql`excluded.name`,
      quality: sql`excluded.quality`,
      level: sql`excluded.level`,
      attributes: sql`excluded.attributes`,
      saleUnit: sql`excluded.sale_unit`,
      priceCents: sql`excluded.price_cents`,
      // Less what unpaid orders hold: their expiry gives it back.
      stock: sql`greatest(0, excluded.stock - coalesce((
        SELECT sum(${orders.quantity})::integer FROM ${orders}
        WHERE ${orders.status} = 'awaiting_payment' AND ${items.id} = ANY (${orders.stockItemIds})
      ), 0))`,
      imageKey: keepImage('image_key', 'items'),
      active: sql`excluded.active`,
      rankingPosition: sql`excluded.ranking_position`,
    }

    /** What an order copies of its item. */
    const seededItem = {
      id: items.id,
      slug: items.slug,
      name: items.name,
      priceCents: items.priceCents,
      imageKey: items.imageKey,
      sellerId: items.sellerId,
      gameServerId: items.gameServerId,
    }
    const itemRows = await tx
      .insert(items)
      .values(
        demoItems.map((item, index) => ({
          ...row(item, itemImages[index]!),
          kind: 'item' as const,
          stock: item.stock,
        })),
      )
      .onConflictDoUpdate({ target: [items.gameServerId, items.slug], set: updateItem })
      .returning(seededItem)
    const itemId = new Map(itemRows.map((item) => [item.slug, item.id]))

    const [kit] = await tx
      .insert(items)
      .values({ ...row(demoKit, itemImages.at(-1)!), kind: 'kit', stock: 0 })
      .onConflictDoUpdate({ target: [items.gameServerId, items.slug], set: updateItem })
      .returning(seededItem)

    const pieceIds = demoKit.pieces.map((piece) => itemId.get(piece.slug)!)
    await tx
      .delete(kitPieces)
      .where(and(eq(kitPieces.kitId, kit!.id), notInArray(kitPieces.pieceId, pieceIds)))
    await tx
      .insert(kitPieces)
      .values(
        demoKit.pieces.map((piece, index) => ({
          kitId: kit!.id,
          pieceId: pieceIds[index]!,
          gameServerId: gameServer!.id,
          role: piece.role,
          sortOrder: index,
        })),
      )
      .onConflictDoUpdate({
        target: [kitPieces.kitId, kitPieces.pieceId],
        set: { role: sql`excluded.role`, sortOrder: sql`excluded.sort_order` },
      })

    await tx
      .insert(settings)
      .values({ id: 1, ...demoSettings })
      .onConflictDoUpdate({ target: settings.id, set: demoSettings })

    const seededItems = new Map<string, SeededItem>([
      ...itemRows.map((item): [string, SeededItem] => [
        item.slug,
        { ...item, stockItemIds: [item.id] },
      ]),
      [kit!.slug, { ...kit!, stockItemIds: pieceIds }],
    ])
    // Before the demo buyer's orders, so those are the newest ones of a fresh database.
    const reviews = await saveDemoReviews(tx, seededItems, demoSettings.termsVersion)
    await saveDemoOrders(tx, {
      buyer,
      sellerUserId,
      items: seededItems,
      termsVersion: demoSettings.termsVersion,
      existing: existingOrders,
    })

    return {
      categories: categoryRows.length,
      items: itemRows.length,
      kits: 1,
      users: accounts.length,
      orders: demoOrders.length,
      reviews,
    }
  })
}
