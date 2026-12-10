// Where Next.js keeps the store's pages between visits (src/lib/store-cache.ts, task 6.4): in this server's
// memory, at most MAX_BYTES, the least recently read page leaving first. next.config.ts names it `cacheHandler`
// (stable since Next.js 14.1); it is plain JavaScript because Next.js loads it as it is, in the server.
//
// Why not Next.js's own: it also writes every page to `.next/server`, which the Docker image keeps read-only
// (only `.next/cache` is the app's). Each write would then fail with a warning in the log, and a writable
// folder would let any made-up address (`/item/abc123`, a 404 kept too) fill the disk of a server shared with
// other projects. In memory the worst case is a page drawn again. A restart or a deploy starts empty, so a
// page is never older than the server that serves it.
//
// Renewal: storeChanged() calls renewEveryPage() below, and in a request also `revalidatePath('/', 'layout')`,
// which reaches revalidateTag() here with the page's implicit tags. A page kept before that moment is
// forgotten, and the next visit draws it again and waits for it. Time (`revalidate` of the layout) is
// Next.js's business: it reads `lastModified` and `cacheControl`.
//
// One state per process, on `globalThis`: Next.js loads this file by itself, and the app's code (bundled, so
// another copy of the module) reaches the same pages through renewEveryPage(), also outside a request, where
// Next.js refuses revalidatePath (the routine that expires a Pix).

/** The most the kept pages may take in memory, in bytes (as the text and data of each page measure). */
export const MAX_BYTES = 50 * 1024 * 1024

/** Next.js's header with a page's tags, its own and the implicit ones of its path. */
const TAGS_HEADER = 'x-next-cache-tags'

/**
 * @typedef {{ value: any, lastModified: number, cacheControl: unknown, tags: string[], bytes: number }} Entry
 */

/** Rough size of a kept value: its HTML, its React data and its segments. */
export function sizeOf(value) {
  if (!value || typeof value !== 'object') return 0
  let bytes = 0
  const add = (part) => {
    if (typeof part === 'string') bytes += part.length
    else if (part && typeof part.byteLength === 'number') bytes += part.byteLength
  }
  add(value.html)
  add(value.rscData)
  add(value.body)
  add(value.data && JSON.stringify(value.data))
  if (value.segmentData instanceof Map)
    for (const segment of value.segmentData.values()) add(segment)
  return bytes
}

/** The tags of a kept value: those Next.js gives `set`, and the page's own header. */
function tagsOf(value, ctx) {
  const header = value?.headers?.[TAGS_HEADER]
  const fromHeader = typeof header === 'string' ? header.split(',') : []
  return [...new Set([...(ctx?.tags ?? []), ...fromHeader])]
}

/** @typedef {{ entries: Map<string, Entry>, renewedAt: Map<string, number>, everyPageAt: number, bytes: number }} State */

/** @returns {State} The kept pages of this process, the same for every copy of this module. */
export function keptPages() {
  const key = Symbol.for('marketplace.keptPages')
  globalThis[key] ??= { entries: new Map(), renewedAt: new Map(), everyPageAt: 0, bytes: 0 }
  return globalThis[key]
}

/** Every page kept until now is forgotten on its next read. */
export function renewEveryPage() {
  keptPages().everyPageAt = Date.now()
}

export default class PageCacheHandler {
  /** @returns {Promise<Entry | null>} */
  async get(key, ctx) {
    const pages = keptPages()
    const entry = pages.entries.get(key)
    if (!entry) return null
    const tags = [...entry.tags, ...(ctx?.softTags ?? [])]
    const renewed = (at) => at >= entry.lastModified
    if (renewed(pages.everyPageAt) || tags.some((tag) => renewed(pages.renewedAt.get(tag) ?? 0))) {
      forget(key)
      return null
    }
    // Read again: it goes to the end, last to leave.
    pages.entries.delete(key)
    pages.entries.set(key, entry)
    return entry
  }

  async set(key, value, ctx) {
    const pages = keptPages()
    forget(key)
    if (!value) return
    const entry = {
      value,
      lastModified: Date.now(),
      cacheControl: ctx?.cacheControl,
      tags: tagsOf(value, ctx),
      bytes: sizeOf(value),
    }
    if (entry.bytes > MAX_BYTES) return
    pages.entries.set(key, entry)
    pages.bytes += entry.bytes
    for (const [oldest] of pages.entries) {
      if (pages.bytes <= MAX_BYTES) break
      forget(oldest)
    }
  }

  /** Every value kept with one of these tags, until now, is forgotten on its next read. */
  async revalidateTag(tags) {
    // Same millisecond as a value kept just before: `>=` in get() forgets that one too.
    const now = Date.now()
    for (const tag of [tags].flat()) keptPages().renewedAt.set(tag, now)
  }

  resetRequestCache() {}
}

function forget(key) {
  const pages = keptPages()
  const entry = pages.entries.get(key)
  if (!entry) return
  pages.entries.delete(key)
  pages.bytes -= entry.bytes
}
