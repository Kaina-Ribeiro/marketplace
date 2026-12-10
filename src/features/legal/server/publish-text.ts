import 'server-only'

// "Textos" of the panel, for the owner only: saves a legal text with its version and date. A new version of
// the terms asks everyone who is buying to accept them again (features/orders/server/create-order.ts).
import { eq, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import { settings } from '@/db/schema'
import { rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import type { LegalPageName } from '../domain/legal-pages'
import { NO_STORE_YET, readLegalText, TEXT_CHANGED } from '../domain/publish'

/** The version on the site now. `changed` is false when it already had this text. */
export type PublishedText = { version: number; updatedAt: Date; changed: boolean }

/** A text the owner typed, and the version the page was opened with; null while there was none. */
export type LegalDraft = { text: string; seenVersion: number | null }

/** Puts the text on the site, or says why not. */
export async function publishText(
  user: User | null,
  page: LegalPageName,
  { text, seenVersion }: LegalDraft,
): Promise<PublishedText | { error: string }> {
  requireRole(user, rolesThat.manageStore)
  const read = readLegalText(text)
  if ('error' in read) return read
  return db.transaction(async (tx) => {
    const where: SQL = eq(settings.id, 1)
    const [row] = await tx.select().from(settings).where(where).for('no key update')
    if (!row) return { error: NO_STORE_YET }
    const now = {
      text: row[`${page}Text`],
      version: row[`${page}Version`],
      updatedAt: row[`${page}UpdatedAt`],
    }
    if (now.text === read.value && now.version !== null && now.updatedAt) {
      return { version: now.version, updatedAt: now.updatedAt, changed: false }
    }
    if (now.version !== seenVersion) return { error: TEXT_CHANGED }
    const saved = { version: (now.version ?? 0) + 1, updatedAt: new Date() }
    await tx
      .update(settings)
      .set({
        [`${page}Text`]: read.value,
        [`${page}Version`]: saved.version,
        [`${page}UpdatedAt`]: saved.updatedAt,
      })
      .where(where)
    return { ...saved, changed: true }
  })
}
