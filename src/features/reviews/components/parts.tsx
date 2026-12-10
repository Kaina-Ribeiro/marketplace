// One review as the item's page and the order's page draw it (it-rev of Item.dc.html).
import { agoText } from '@/lib/dates'
import { starRow, starsLabel, type PublicReview } from '../domain/review'

/** The first letter of the name, the stars and the comment; `now` is the server's clock. */
export function ReviewEntry({ review, now }: { review: PublicReview; now: string }) {
  const stars = starRow(review.stars)
  return (
    <>
      <span className="it-uav" aria-hidden="true">
        {[...review.author][0]!.toUpperCase()}
      </span>
      <div>
        <p className="it-rh">
          <strong>{review.author}</strong>
          <span>
            <time dateTime={review.createdAt}>{agoText(review.createdAt, now)}</time>
          </span>
        </p>
        <p className="it-rst" role="img" aria-label={starsLabel(review.stars)}>
          <span aria-hidden="true">{stars.on}</span>
          <span aria-hidden="true">{stars.off}</span>
        </p>
        {review.comment ? <p className="it-rtx">{review.comment}</p> : null}
      </div>
    </>
  )
}
