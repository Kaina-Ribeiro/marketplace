import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PageCacheHandler, {
  keptPages,
  MAX_BYTES,
  renewEveryPage,
  sizeOf,
} from './page-cache-handler.mjs'

/** A kept page as Next.js gives it: its HTML, its React data and its tags header. */
const page = (html: string, tags = '_N_T_/layout,_N_T_/item/x') => ({
  kind: 'APP_PAGE',
  html,
  rscData: Buffer.from('rsc'),
  headers: { 'x-next-cache-tags': tags },
  status: 200,
})

const handler = () => new PageCacheHandler()

beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('marketplace.keptPages')]
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('PageCacheHandler', () => {
  it('gives back what was kept, with its time and lifetime, to any instance', async () => {
    const cacheControl = { revalidate: 60, expire: 31536000 }
    await handler().set('k', page('<p>1</p>'), { cacheControl })
    const entry = await handler().get('k', {})
    expect(entry?.value.html).toBe('<p>1</p>')
    expect(entry?.lastModified).toBe(Date.now())
    expect(entry?.cacheControl).toEqual(cacheControl)
  })

  it('has nothing for a key never kept', async () => {
    expect(await handler().get('none', {})).toBeNull()
  })

  it('forgets a page once one of its tags is renewed, so the next visit draws it again', async () => {
    const cache = handler()
    await cache.set('item', page('<p>old</p>'), {})
    await cache.set('other', page('<p>panel</p>', '_N_T_/painel'), {})
    vi.advanceTimersByTime(1000)
    // storeChanged(): revalidatePath('/', 'layout') reaches the handler as the layout's implicit tag.
    await cache.revalidateTag(['_N_T_/layout'])
    expect(await cache.get('item', {})).toBeNull()
    expect(await cache.get('other', {})).not.toBeNull()
  })

  it('also forgets a page kept in the same millisecond as the renewal', async () => {
    const cache = handler()
    await cache.set('item', page('<p>old</p>'), {})
    await cache.revalidateTag('_N_T_/layout')
    expect(await cache.get('item', {})).toBeNull()
  })

  it('keeps a page drawn after the renewal', async () => {
    const cache = handler()
    await cache.revalidateTag(['_N_T_/layout'])
    vi.advanceTimersByTime(1)
    await cache.set('item', page('<p>new</p>'), {})
    expect((await cache.get('item', {}))?.value.html).toBe('<p>new</p>')
  })

  it('forgets every page kept until renewEveryPage(), outside a request too', async () => {
    const cache = handler()
    await cache.set('item', page('<p>old</p>'), {})
    await cache.set('panel', page('<p>panel</p>', '_N_T_/painel'), {})
    renewEveryPage()
    vi.advanceTimersByTime(1)
    await cache.set('home', page('<p>new</p>'), {})
    expect(await cache.get('item', {})).toBeNull()
    expect(await cache.get('panel', {})).toBeNull()
    expect((await cache.get('home', {}))?.value.html).toBe('<p>new</p>')
  })

  it('keeps one state per process, which another copy of this module reaches', async () => {
    await handler().set('item', page('<p>old</p>'), {})
    vi.resetModules()
    const copy = await import('./page-cache-handler.mjs')
    expect(copy.keptPages).not.toBe(keptPages)
    expect(copy.keptPages()).toBe(keptPages())
    copy.renewEveryPage()
    expect(await handler().get('item', {})).toBeNull()
  })

  it('checks the tags Next.js gives `set` and `get` too', async () => {
    const cache = handler()
    await cache.set('a', page('<p>a</p>', ''), { tags: ['store'] })
    await cache.set('b', page('<p>b</p>', ''), {})
    vi.advanceTimersByTime(1)
    await cache.revalidateTag(['store'])
    expect(await cache.get('a', {})).toBeNull()
    expect(await cache.get('b', { softTags: ['store'] })).toBeNull()
  })

  it('lets the least recently read page go first when it passes MAX_BYTES', async () => {
    const cache = handler()
    const third = 'x'.repeat(Math.floor(MAX_BYTES / 3))
    await cache.set('a', page(third), {})
    await cache.set('b', page(third), {})
    await cache.get('a', {})
    await cache.set('c', page(third), {})
    expect(await cache.get('b', {})).toBeNull()
    expect(await cache.get('a', {})).not.toBeNull()
    expect(await cache.get('c', {})).not.toBeNull()
    expect(keptPages().bytes).toBeLessThanOrEqual(MAX_BYTES)
  })

  it('never keeps a single page larger than MAX_BYTES', async () => {
    const cache = handler()
    await cache.set('huge', page('x'.repeat(MAX_BYTES + 1)), {})
    expect(await cache.get('huge', {})).toBeNull()
    expect(keptPages().bytes).toBe(0)
  })

  it('replaces a key without counting it twice, and forgets it on null', async () => {
    const cache = handler()
    await cache.set('k', page('12345'), {})
    await cache.set('k', page('123'), {})
    expect(keptPages().bytes).toBe(sizeOf(page('123')))
    await cache.set('k', null, {})
    expect(await cache.get('k', {})).toBeNull()
    expect(keptPages().bytes).toBe(0)
  })
})

describe('sizeOf', () => {
  it('counts the HTML, the React data and the segments', () => {
    const segments = new Map([['/a', Buffer.from('12')]])
    expect(sizeOf({ html: 'abc', rscData: Buffer.from('1234'), segmentData: segments })).toBe(9)
    expect(sizeOf(null)).toBe(0)
  })
})
