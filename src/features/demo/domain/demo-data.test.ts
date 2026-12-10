// Unit tests for the demo data: every reference inside it resolves, slugs are unique and safe in
// a URL, and the seed refuses production.
import { describe, expect, it } from 'vitest'
import {
  assertCanSeed,
  demoCategories,
  demoItems,
  demoKit,
  demoOrders,
  demoSettings,
  demoShowcaseItems,
  demoUsers,
} from './demo-data'

const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/

describe('demo data', () => {
  it('has 10 categories, 23 showcase items, 2 kit-only pieces and 1 kit', () => {
    expect(demoCategories).toHaveLength(10)
    expect(demoShowcaseItems).toHaveLength(23)
    expect(demoShowcaseItems.every((item) => item.active)).toBe(true)
    expect(demoItems.filter((item) => !item.active).map((item) => item.slug)).toEqual([
      'roupa-ronin-feminino',
      'chapeu-ronin-feminino',
    ])
    expect(demoKit.pieces).toHaveLength(3)
  })

  it('has orders of items that exist, above the minimum, with a key of their own', () => {
    const prices = new Map([...demoItems, demoKit].map((item) => [item.slug, item.priceCents]))
    for (const order of demoOrders) {
      expect(prices.get(order.itemSlug)! * order.quantity).toBeGreaterThanOrEqual(
        demoSettings.minOrderCents,
      )
    }
    expect(new Set(demoOrders.map((order) => order.checkoutKey)).size).toBe(demoOrders.length)
  })

  it('uses unique, URL-safe slugs', () => {
    const itemSlugs = [...demoItems.map((item) => item.slug), demoKit.slug]
    const categorySlugs = demoCategories.map((category) => category.slug)
    for (const slug of [...itemSlugs, ...categorySlugs]) expect(slug).toMatch(slugPattern)
    expect(new Set(itemSlugs).size).toBe(itemSlugs.length)
    expect(new Set(categorySlugs).size).toBe(categorySlugs.length)
  })

  it('points every item and kit piece at rows that exist', () => {
    const categorySlugs = new Set(demoCategories.map((category) => category.slug))
    for (const item of [...demoItems, demoKit]) expect(categorySlugs).toContain(item.categorySlug)
    const itemSlugs = new Set(demoItems.map((item) => item.slug))
    for (const piece of demoKit.pieces) expect(itemSlugs).toContain(piece.slug)
  })

  it('adds the kit pieces up to "Separado R$ 90,00" with 1 left', () => {
    const pieces = demoKit.pieces.map((piece) =>
      demoItems.find((item) => item.slug === piece.slug)!,
    )
    expect(pieces.reduce((sum, piece) => sum + piece.priceCents, 0)).toBe(9000)
    expect(Math.min(...pieces.map((piece) => piece.stock))).toBe(1)
  })

  it('ranks 8 entries, 1 to 8, once each', () => {
    const positions = [...demoItems, demoKit]
      .map((item) => item.rankingPosition)
      .filter((position) => position !== null)
      .sort((a, b) => a - b)
    expect(positions).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('has one account per role', () => {
    expect(demoUsers.map((user) => user.role).sort()).toEqual(['buyer', 'owner', 'seller'])
  })
})

describe('assertCanSeed', () => {
  it('refuses production and allows local and staging', () => {
    expect(() => assertCanSeed('production')).toThrow(/production/)
    expect(() => assertCanSeed('local')).not.toThrow()
    expect(() => assertCanSeed('staging')).not.toThrow()
  })
})
