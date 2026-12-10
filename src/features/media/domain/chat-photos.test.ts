import { describe, expect, it } from 'vitest'
import { longestSide, newChatPhotoKey } from './chat-photos'
import { imageObjectKey, isImageKey } from './images'

describe('longestSide', () => {
  it('never enlarges', () => {
    expect(longestSide(1000, 600, 'full')).toBe(1000)
    expect(longestSide(300, 200, 'thumb')).toBe(300)
  })

  it('counts pixels: a very tall screenshot keeps the width its text needs', () => {
    // A 4K screen.
    expect(longestSide(3840, 2160, 'full')).toBe(3399)
    // A conversation captured whole: 1080 wide becomes 900, not the 320 of a 2,400 px side.
    const tall = longestSide(1080, 8000, 'full')
    expect(Math.round((tall * 1080) / 8000)).toBeGreaterThan(900)
  })

  it('fits what WebP accepts, however long', () => {
    expect(longestSide(50_000, 10, 'full')).toBe(12_000)
    expect(longestSide(1, 1, 'thumb')).toBe(1)
  })
})

describe('newChatPhotoKey', () => {
  it('is not a key of the public images', () => {
    const key = newChatPhotoKey()
    expect(key).toMatch(/^chat\/[0-9a-f-]{36}$/)
    expect(isImageKey(key)).toBe(false)
    expect(() => imageObjectKey(key, 'full')).toThrow()
  })
})
