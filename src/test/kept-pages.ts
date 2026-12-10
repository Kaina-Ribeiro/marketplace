// The store's kept pages in an integration test (src/lib/store-cache.ts): did a write renew them?
import { keptPages } from '@/lib/page-cache-handler.mjs'

/** Runs `write` and says whether it renewed every kept page of the store (storeChanged()). */
export async function renewsKeptPages(write: () => Promise<unknown>): Promise<boolean> {
  keptPages().everyPageAt = 0
  await write()
  return keptPages().everyPageAt > 0
}
