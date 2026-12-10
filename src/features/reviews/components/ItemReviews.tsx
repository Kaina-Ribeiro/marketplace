// "Avaliações" of the item and kit pages (Item.dc.html, Kit.dc.html). The artboard shows 3 of 21 and has no
// button for the others, nor the section without any: both are proposals.
import { formatNumber } from '@/lib/number'
import type { PublicReview } from '../domain/review'
import { ReviewEntry } from './parts'
import { ReviewList } from './ReviewList'

/** The section; `count` is of all the reviews, `reviews` the newest ones. */
export function ItemReviews({
  kind,
  count,
  reviews,
  now,
}: {
  kind: 'item' | 'kit'
  count: number
  reviews: PublicReview[]
  now: string
}) {
  return (
    <section className="it-card it-reviews" aria-labelledby="h-rev">
      <h2 className="it-h3" id="h-rev" tabIndex={-1}>
        Avaliações {count > 0 ? <span>{formatNumber(count)}</span> : null}
      </h2>
      {reviews.length > 0 ? (
        <ReviewList
          entries={reviews.map((review, index) => (
            <ReviewEntry key={index} review={review} now={now} />
          ))}
        />
      ) : (
        <p className="it-rnone">
          Este {kind} ainda não tem avaliações. Quem compra avalia depois de receber.
        </p>
      )}
    </section>
  )
}
