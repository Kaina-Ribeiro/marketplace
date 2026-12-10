import 'server-only'
// Reads of the store settings: the one `settings` row the owner edits (product spec, "configuracoes";
// plan, "Valores da loja"). Every store value on screen comes from here, never from code.
import { eq } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '@/db/client'
import { settings } from '@/db/schema'

/** The settings row as stored. It holds no secret, so pages may read any column. */
export type Settings = typeof settings.$inferSelect

/**
 * The single settings row, or null while it does not exist yet (a fresh database before
 * `pnpm seed` or the owner's first save); callers then show nothing that depends on it.
 * Memoized per request with React `cache()`, so the layout and a page share one query. Across requests,
 * the store's kept pages keep it with them (src/lib/store-cache.ts): saveStore() renews them.
 */
export const getSettings = cache(async (): Promise<Settings | null> => {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1)
  return row ?? null
})
