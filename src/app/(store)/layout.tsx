// The store's kept pages (task 6.4, src/lib/store-cache.ts): the home, the catalog, an item and a kit. Each is
// drawn on its first visit and served as it is until storeChanged() or `revalidate` seconds; who is logged in
// comes in the browser (StoreFrame). Pages that depend on the visit (the order, the purchases, the login, the
// legal texts, the search) are in src/app/(site)/, drawn on each visit.
import type { ReactNode } from 'react'
import { StoreFrame } from '@/features/shell/components/StoreFrame'

/** STORE_REVALIDATE of src/lib/store-cache.ts (Next.js reads this value from the file, so it is written out). */
export const revalidate = 60

/** Wraps every kept page. */
export default function StoreLayout({ children }: { children: ReactNode }) {
  return <StoreFrame>{children}</StoreFrame>
}
