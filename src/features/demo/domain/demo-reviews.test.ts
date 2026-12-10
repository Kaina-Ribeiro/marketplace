import { describe, expect, it } from 'vitest'
import { ratingAverage } from '@/features/catalog/domain/numbers'
import { cleanReview } from '@/features/reviews/domain/review'
import { demoItems, demoKit, demoOrders, demoShowcaseItems, demoUsers } from './demo-data'
import { demoRatings, demoReviewers, demoReviews } from './demo-reviews'

const of = (slug: string) => demoReviews.filter((review) => review.itemSlug === slug)

describe('demoReviews', () => {
  it('gives each of the 24 cards of the prototype its rating, and nothing else', () => {
    const shown = [...demoShowcaseItems, demoKit].map((item) => item.slug)
    expect(Object.keys(demoRatings).sort()).toEqual(shown.sort())
    // The kit's outfit and hat have no card in the prototype: they show a page without reviews.
    expect(demoItems.map((item) => item.slug)).toContain('roupa-ronin-feminino')
    expect(of('roupa-ronin-feminino')).toEqual([])
    for (const [slug, [average, count]] of Object.entries(demoRatings)) {
      const stars = of(slug).map((review) => review.stars)
      expect(stars, slug).toHaveLength(count)
      const sum = stars.reduce((total, one) => total + one, 0)
      expect(ratingAverage(sum / count), slug).toBe(ratingAverage(average))
    }
  })

  it('begins with what the artboards show', () => {
    expect(of('perola-de-forca-nivel-4').slice(0, 3)).toMatchObject([
      { stars: 5, comment: 'Chegou no correio em poucos minutos. Recomendo.' },
      { stars: 5, comment: 'Primeira compra aqui. A Lumi respondeu rápido no chat.' },
      { stars: 5, comment: 'Pérola certinha, igual ao anúncio.' },
    ])
    const [, second, third] = of('perola-de-forca-nivel-4').map(
      (review) => demoReviewers[review.reviewer]!.name,
    )
    expect([second, third]).toEqual(['Lu.Neves', 'CaioFenix'])
    expect(of(demoKit.slug)[2]?.comment).toBe('Vieram as 3 peças juntas, igual ao anúncio.')
  })

  it('has only reviews a person could write, the newest first and never in the future', () => {
    for (const { stars, comment } of demoReviews) {
      expect(cleanReview({ stars, comment })).toEqual({ stars, comment })
    }
    for (const slug of Object.keys(demoRatings)) {
      const ages = of(slug).map((review) => review.minutesAgo)
      expect(ages.every((age) => age > 0)).toBe(true)
      expect(ages).toEqual([...ages].sort((a, b) => a - b))
      const comments = of(slug).flatMap((review) => review.comment ?? [])
      expect(new Set(comments).size, slug).toBe(comments.length)
    }
  })

  it('never is of the people who log in, and has a key of its own', () => {
    const accounts = demoUsers.map((user) => user.email)
    expect(demoReviewers.filter((reviewer) => accounts.includes(reviewer.email))).toEqual([])
    expect(new Set(demoReviewers.map((reviewer) => reviewer.name)).size).toBe(demoReviewers.length)
    const keys = [...demoReviews, ...demoOrders].map((order) => order.checkoutKey)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
