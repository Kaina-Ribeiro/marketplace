// The browser's side of the store's kept pages (src/lib/store-cache.ts): when this tab itself changed
// something they show. A server action tells Next.js, which drops the browser's copies; a write through a
// route handler (a review, `/api/orders/<number>/review`) cannot, so its form says it here, and
// features/shell/components/KeptPagesFresh.tsx asks the server again for a page the tab held from before.

let changedAt = 0

/** This tab wrote something the store's pages show, through a route handler. */
export function storeChangedHere(): void {
  changedAt = Date.now()
}

/** When this tab last did, in ms (0: never). */
export function storeChangedHereAt(): number {
  return changedAt
}
