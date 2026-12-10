import 'server-only'

// The store's public pages kept between visits (task 6.4): the home, the catalog, an item and a kit
// (`src/app/(store)/`). Each is drawn on its first visit and then served as it is, the same for everyone,
// without reading the database. Who is logged in is not part of it: the header asks /api/account in the
// browser (features/shell/components/StoreHeader.tsx).
//
// - Kept where: in the server's memory (page-cache-handler.mjs), at most 50 MB; a new deploy or a restart
//   starts empty. Two copies of the app would keep two caches, each renewed by its own writes.
// - Renewed when: `storeChanged()`, after a write commits (an item, a kit, the stock, an order that takes or
//   gives back stock, a payment, a review, the store settings, the ranking), the routine's included. The next
//   visit draws the page again and waits for it: it never shows what was there before the write.
// - Late at most STORE_REVALIDATE seconds (the `revalidate` of src/app/(store)/layout.tsx and `expireTime` of
//   next.config.ts): what changes without a write of the app, that is the 7 days of "vendas na semana" and a
//   change made straight in the database. A page kept longer is drawn again before the visit gets it.
// - In the browser: Next.js keeps a page it prefetched for 5 minutes, and only an experimental option changes
//   that. A server action that calls storeChanged() empties the browser's copies of that visitor at once.
//   Otherwise KeptPagesFresh.tsx asks the server again on a move to a page whose copy may be older than
//   STORE_REVALIDATE, or older than a write the tab made through a route handler (src/lib/fresh-pages.ts).
// - Nothing of the store is drawn by `next build`: it has no database and not the deploy's own variables
//   (one Docker image, built with placeholders, serves staging and production). `[slug]` pages list no slug at
//   build, and a page without one reads nothing while `env.building`; the cache never serves a build's page.
import { revalidatePath } from 'next/cache'
import { renewEveryPage } from './page-cache-handler.mjs'

/** Seconds a kept page may stay after something changed without storeChanged(): src/app/(store)/layout.tsx. */
export const STORE_REVALIDATE = 60

/**
 * Something the store's pages show changed: every kept page is drawn again on its next visit. Call it after
 * the transaction commits, never inside it, or a visit in between would keep what was there before.
 *
 * Inside a request (a server action, a route handler) Next.js is told too, so the browser that made the change
 * drops the pages it holds. Outside one (the routine of the orders) Next.js throws, and the kept pages alone
 * are renewed.
 */
export function storeChanged(): void {
  renewEveryPage()
  try {
    revalidatePath('/', 'layout')
  } catch {
    // Outside a request: the kept pages are renewed above.
  }
}

/** `write`, then storeChanged() once it committed: `return afterStoreWrite(db.transaction(…))`. */
export async function afterStoreWrite<Result>(write: PromiseLike<Result>): Promise<Result> {
  const result = await write
  storeChanged()
  return result
}
