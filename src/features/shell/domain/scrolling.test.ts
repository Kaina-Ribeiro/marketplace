// The script that marks the page while it scrolls, run here against a fake page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scrollBootScript } from './scrolling'

/** Runs the script; `mouse` is whether there is one. Returns how to scroll and the marks on <html>. */
function boot(mouse: boolean) {
  const marks = new Set<string>()
  const documentElement = {
    setAttribute: (name: string) => marks.add(name),
    removeAttribute: (name: string) => marks.delete(name),
  }
  let scroll = () => {}
  new Function('document', 'matchMedia', 'addEventListener', scrollBootScript)(
    { documentElement },
    () => ({ matches: mouse }),
    (_: string, listener: () => void) => {
      scroll = listener
    },
  )
  return { marks, scroll: () => scroll() }
}

describe('scrollBootScript', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('marks the page while it scrolls and a moment after', () => {
    const { marks, scroll } = boot(true)
    scroll()
    vi.advanceTimersByTime(250)
    scroll()
    vi.advanceTimersByTime(250)
    expect([...marks]).toEqual(['data-scrolling'])
    vi.advanceTimersByTime(50)
    expect([...marks]).toEqual([])
  })

  it('leaves a phone alone', () => {
    const { marks, scroll } = boot(false)
    scroll()
    expect([...marks]).toEqual([])
  })
})
