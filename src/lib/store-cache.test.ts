import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Next.js's revalidatePath as the tests set it: the calls, and what it does (throw, outside a request). */
const next = vi.hoisted(() => ({ calls: [] as unknown[][], act: () => {} }))
vi.mock('next/cache', () => ({
  // A plain function, not vi.fn(): Vitest fails a test whose vi.fn() threw, even when the error was caught.
  revalidatePath: (...args: unknown[]) => {
    next.calls.push(args)
    next.act()
  },
}))

const { afterStoreWrite, storeChanged } = await import('./store-cache')
const { keptPages } = await import('./page-cache-handler.mjs')

beforeEach(() => {
  next.calls = []
  next.act = () => {}
  keptPages().everyPageAt = 0
})

describe('storeChanged', () => {
  it('renews every kept page, and tells Next.js: the layout of the root, with all under it', () => {
    storeChanged()
    expect(keptPages().everyPageAt).toBeGreaterThan(0)
    expect(next.calls).toEqual([['/', 'layout']])
  })

  it('renews the kept pages outside a request too (the routine), where Next.js throws', () => {
    next.act = () => {
      throw new Error('Invariant: static generation store missing in revalidatePath /')
    }
    expect(() => storeChanged()).not.toThrow()
    expect(keptPages().everyPageAt).toBeGreaterThan(0)
    expect(next.calls).toHaveLength(1)
  })
})

describe('afterStoreWrite', () => {
  it('renews the pages after the write is done, and gives its result', async () => {
    let done = false
    let doneWhenRenewed: boolean | null = null
    next.act = () => {
      doneWhenRenewed = done
    }
    const write = new Promise<string>((resolve) =>
      setTimeout(() => {
        done = true
        resolve('saved')
      }, 1),
    )
    await expect(afterStoreWrite(write)).resolves.toBe('saved')
    expect(doneWhenRenewed).toBe(true)
  })

  it('renews nothing when the write failed: nothing changed', async () => {
    await expect(afterStoreWrite(Promise.reject(new Error('rolled back')))).rejects.toThrow()
    expect(next.calls).toEqual([])
    expect(keptPages().everyPageAt).toBe(0)
  })
})
