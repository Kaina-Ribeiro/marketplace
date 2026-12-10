// Test helpers for the panel: a shop with one person per role and two sellers. Integration tests only.
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { categories, sellers, users } from '@/db/schema'
import type { Role, User } from '@/features/auth/domain/account'
import { AccessError } from '@/features/auth/domain/access'
import { createCatalogBase, createSeller, resetCatalog, type CatalogBase } from './catalog'
import { createBuyer } from './orders'

/** Inserts an account with this role and returns it as getCurrentUser() does. */
export async function createPerson(name: string, role: Role): Promise<User> {
  const { id } = await createBuyer(name)
  const [row] = await db.update(users).set({ role }).where(eq(users.id, id)).returning({
    id: users.id,
    name: users.name,
    email: users.email,
    role: users.role,
  })
  return row!
}

/** Empties the catalog and the people, and creates a shop where Lumi and Lia sell and Bel is the owner. */
export async function createShop() {
  await resetCatalog()
  const base = await createCatalogBase()
  await db
    .update(categories)
    .set({ slug: 'perolas', name: 'Pérolas' })
    .where(eq(categories.id, base.category.id))
  const [kits] = await db.insert(categories).values({ name: 'Kits', slug: 'kits' }).returning()
  const people = {
    lumi: await createPerson('Lumi', 'seller'),
    lia: await createPerson('Lia', 'seller'),
    bel: await createPerson('Bel', 'owner'),
    rafa: await createPerson('Rafa_OB', 'buyer'),
  }
  await db.update(sellers).set({ userId: people.lumi.id }).where(eq(sellers.id, base.seller.id))
  const liaSeller = await createSeller('Lia')
  await db.update(sellers).set({ userId: people.lia.id }).where(eq(sellers.id, liaSeller.id))
  /** The same shop, for rows sold by Lia. */
  const ofLia: CatalogBase = { ...base, seller: liaSeller }
  return { base, ofLia, kits: kits!, ...people }
}

export type Shop = Awaited<ReturnType<typeof createShop>>

/** The status a refused access has, or what the call answered. */
export const statusOf = (call: Promise<unknown>) =>
  call.then(
    () => 'allowed' as const,
    (error: unknown) => {
      if (error instanceof AccessError) return error.status
      throw error
    },
  )
