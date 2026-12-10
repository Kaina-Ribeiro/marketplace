// Integration tests for the catalog tables: what the database itself guarantees, whatever code
// writes to it (slug per game server, the kit rules of a product decision, a single settings row).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import {
  createCatalogBase,
  createGameServer,
  createItem,
  createKit,
  resetCatalog,
} from '@/test/catalog'
import { items, kitPieces, settings, users } from '.'

/** Runs `write` and returns the Postgres error code it failed with (or `null`). */
async function errorCode(write: () => Promise<unknown>): Promise<string | null> {
  try {
    await write()
    return null
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause
    return cause?.code ?? (error as { code?: string }).code ?? 'unknown'
  }
}

const UNIQUE_VIOLATION = '23505'
const FOREIGN_KEY_VIOLATION = '23503'
const CHECK_VIOLATION = '23514'

beforeEach(async () => {
  await resetCatalog()
  await db.delete(settings)
})

describe('items', () => {
  it('creates an item and a kit made of items', async () => {
    const base = await createCatalogBase()
    const outfit = await createItem(base, { slug: 'roupa', quality: 'epic', stock: 2 })
    const kit = await createKit(base, [{ id: outfit.id, role: 'outfit' }], { slug: 'kit' })

    expect(outfit).toMatchObject({ kind: 'item', quality: 'epic', stock: 2, active: true })
    expect(outfit.rankingPosition).toBeNull()
    expect(outfit.attributes).toEqual([])
    expect(kit).toMatchObject({ kind: 'kit', stock: 0 })
    const pieces = await db.select().from(kitPieces).where(eq(kitPieces.kitId, kit.id))
    expect(pieces).toMatchObject([{ pieceId: outfit.id, role: 'outfit', sortOrder: 0 }])
  })

  it('keeps a slug unique per game server, not across game servers', async () => {
    const base = await createCatalogBase()
    const other = { ...base, gameServer: await createGameServer() }
    await createItem(base, { slug: 'perola-nv4' })

    expect(await errorCode(() => createItem(other, { slug: 'perola-nv4' }))).toBeNull()
    expect(await errorCode(() => createItem(base, { slug: 'perola-nv4' }))).toBe(UNIQUE_VIOLATION)
  })

  it('refuses negative stock, negative price and a ranking position below 1', async () => {
    const base = await createCatalogBase()
    expect(await errorCode(() => createItem(base, { stock: -1 }))).toBe(CHECK_VIOLATION)
    expect(await errorCode(() => createItem(base, { priceCents: -1 }))).toBe(CHECK_VIOLATION)
    expect(await errorCode(() => createItem(base, { rankingPosition: 0 }))).toBe(CHECK_VIOLATION)
  })

  it('refuses stock on a kit (its stock comes from the pieces)', async () => {
    const base = await createCatalogBase()
    expect(await errorCode(() => createItem(base, { kind: 'kit', stock: 1 }))).toBe(CHECK_VIOLATION)
  })
})

describe('kit_pieces', () => {
  it('refuses a piece from another game server', async () => {
    const base = await createCatalogBase()
    const other = { ...base, gameServer: await createGameServer() }
    const foreignPiece = await createItem(other)
    const kit = await createKit(base, [])

    const code = await errorCode(() =>
      db.insert(kitPieces).values({
        kitId: kit.id,
        pieceId: foreignPiece.id,
        gameServerId: base.gameServer.id,
        role: 'hat',
      }),
    )
    expect(code).toBe(FOREIGN_KEY_VIOLATION)
  })

  it('refuses a kit as a piece and an item as the kit', async () => {
    const base = await createCatalogBase()
    const kit = await createKit(base, [])
    const otherKit = await createKit(base, [])
    const item = await createItem(base)
    const piece = await createItem(base)
    const row = { gameServerId: base.gameServer.id, role: 'weapon' as const }

    expect(
      await errorCode(() =>
        db.insert(kitPieces).values({ ...row, kitId: kit.id, pieceId: otherKit.id }),
      ),
    ).toBe(FOREIGN_KEY_VIOLATION)
    expect(
      await errorCode(() =>
        db.insert(kitPieces).values({ ...row, kitId: item.id, pieceId: piece.id }),
      ),
    ).toBe(FOREIGN_KEY_VIOLATION)
  })

  it('refuses the same piece twice in one kit', async () => {
    const base = await createCatalogBase()
    const piece = await createItem(base)
    const kit = await createKit(base, [{ id: piece.id, role: 'hat' }])
    const code = await errorCode(() =>
      db.insert(kitPieces).values({
        kitId: kit.id,
        pieceId: piece.id,
        gameServerId: base.gameServer.id,
        role: 'hat',
      }),
    )
    expect(code).toBe(UNIQUE_VIOLATION)
  })

  it('refuses to turn a piece into a kit or move it to another game server', async () => {
    const base = await createCatalogBase()
    const other = await createGameServer()
    const piece = await createItem(base)
    await createKit(base, [{ id: piece.id, role: 'outfit' }])

    expect(
      await errorCode(() =>
        db.update(items).set({ kind: 'kit', stock: 0 }).where(eq(items.id, piece.id)),
      ),
    ).toBe(FOREIGN_KEY_VIOLATION)
    expect(
      await errorCode(() =>
        db.update(items).set({ gameServerId: other.id }).where(eq(items.id, piece.id)),
      ),
    ).toBe(FOREIGN_KEY_VIOLATION)
  })

  it('removes the piece links when the kit is deleted, and keeps the pieces', async () => {
    const base = await createCatalogBase()
    const piece = await createItem(base)
    const kit = await createKit(base, [{ id: piece.id, role: 'outfit' }])

    await db.delete(items).where(eq(items.id, kit.id))
    expect(await db.select().from(kitPieces)).toEqual([])
    expect(await db.select().from(items).where(eq(items.id, piece.id))).toHaveLength(1)
  })
})

describe('settings', () => {
  const values = {
    minOrderCents: 500,
    pixExpiryMinutes: 15,
    autoConfirmDays: 3,
  }

  it('holds one row only', async () => {
    const [row] = await db.insert(settings).values(values).returning()
    expect(row).toMatchObject({ id: 1, autoConfirmDays: 3, whatsappUrl: null })
    expect(await errorCode(() => db.insert(settings).values(values))).toBe(UNIQUE_VIOLATION)
    expect(await errorCode(() => db.insert(settings).values({ ...values, id: 2 }))).toBe(
      CHECK_VIOLATION,
    )
  })

  it.each([0, -1, 1441])('refuses %i minutes to send an order', async (deliveryMinutes) => {
    const insert = () => db.insert(settings).values({ ...values, deliveryMinutes })
    expect(await errorCode(insert)).toBe(CHECK_VIOLATION)
  })
})

describe('users', () => {
  it('generates an id, defaults to buyer and keeps e-mails unique', async () => {
    const [user] = await db
      .insert(users)
      .values({ name: 'Comprador', email: 'comprador@marketplace.test' })
      .returning()
    expect(user).toMatchObject({ role: 'buyer', emailVerified: false, image: null })
    expect(user!.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(
      await errorCode(() =>
        db.insert(users).values({ name: 'Outro', email: 'comprador@marketplace.test' }),
      ),
    ).toBe(UNIQUE_VIOLATION)
  })
})
