// Unit tests for the image rules: format sniffing from the file's first bytes (never the name or
// the declared type), key shape and the object path of each size.
import { describe, expect, it } from 'vitest'
import { imageObjectKey, isImageKey, newImageKey, sniffImageFormat } from './images'

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(
    values.flatMap((value) =>
      typeof value === 'string' ? [...value].map((char) => char.charCodeAt(0)) : [value],
    ),
  )

describe('sniffImageFormat', () => {
  it.each([
    ['jpeg', bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0)],
    ['png', bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0)],
    ['gif', bytes('GIF89a', 0)],
    ['gif', bytes('GIF87a', 0)],
    ['webp', bytes('RIFF', 0, 0, 0, 0, 'WEBP', 'VP8 ')],
  ])('recognises %s', (format, file) => {
    expect(sniffImageFormat(file)).toBe(format)
  })

  it.each([
    ['svg', bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['xml-wrapped svg', bytes('<?xml version="1.0"?><svg/>')],
    ['html', bytes('<!doctype html><script>')],
    ['pdf', bytes('%PDF-1.7')],
    ['a RIFF that is not WEBP (wav)', bytes('RIFF', 0, 0, 0, 0, 'WAVE')],
    ['empty', bytes()],
    ['too short', bytes(0xff, 0xd8)],
  ])('refuses %s', (_name, file) => {
    expect(sniffImageFormat(file)).toBeNull()
  })
})

describe('image keys', () => {
  it('generates a fresh key under images/ every time', () => {
    const first = newImageKey()
    expect(isImageKey(first)).toBe(true)
    expect(first).toMatch(/^images\/[0-9a-f-]{36}$/)
    expect(newImageKey()).not.toBe(first)
  })

  it.each([
    '',
    'images/',
    '../etc/passwd',
    'images/../secret',
    'images/123e4567-e89b-42d3-a456-426614174000/../../x',
    'images/123E4567-E89B-42D3-A456-426614174000',
    '/images/123e4567-e89b-42d3-a456-426614174000',
    'images/123e4567-e89b-42d3-a456-426614174000?x=1',
  ])('refuses the malformed key %j', (key) => {
    expect(isImageKey(key)).toBe(false)
  })

  it('stores each size as its own WebP object under the key', () => {
    const key = 'images/123e4567-e89b-42d3-a456-426614174000'
    expect(isImageKey(key)).toBe(true)
    expect(imageObjectKey(key, 'full')).toBe(`${key}/full.webp`)
    expect(imageObjectKey(key, 'thumb')).toBe(`${key}/thumb.webp`)
  })

  it('refuses to build an object path from a malformed key', () => {
    expect(() => imageObjectKey('../x', 'full')).toThrow(/Invalid image key/)
  })
})
