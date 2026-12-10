'use client'
// The review of an order, for the owner: she hides one that does not belong in the store, and shows it again.
// It has no drawing: it is a part of the box "Só a dona vê" [proposal].
import { SendProblem } from '@/lib/ui/panel/SendProblem'
import { useSend } from '@/lib/ui/panel/use-send'
import { starRow, starsLabel } from '../domain/review'
import { showReview } from '../server/panel-actions'
import type { getOrderReview } from '../server/reviews'

type Review = NonNullable<Awaited<ReturnType<typeof getOrderReview>>>

/** Stars, comment, where it shows, and the button. `kind`: what was bought, whose page shows it. */
export function ReviewSwitch({
  order,
  kind,
  review,
}: {
  order: number
  kind: 'item' | 'kit'
  review: Review
}) {
  const { pending, problem, send } = useSend()
  const stars = starRow(review.stars)
  return (
    <div className="pn-rev">
      <h3>
        Avaliação{' '}
        <span className="pn-stars" role="img" aria-label={starsLabel(review.stars)}>
          <span aria-hidden="true">{stars.on}</span>
          <span aria-hidden="true">{stars.off}</span>
        </span>
      </h3>
      {review.comment ? <q>{review.comment}</q> : null}
      <div className="pn-rev-go">
        <p role="status">
          {review.visible ? `Aparece na página do ${kind}.` : 'Escondida. Só o comprador vê.'}
        </p>
        <button
          type="button"
          className="pn-txt"
          aria-disabled={pending}
          onClick={() =>
            send(
              () => showReview(order, !review.visible),
              () => {},
            )
          }
        >
          {review.visible ? 'Esconder da loja' : 'Mostrar na loja'}
        </button>
      </div>
      <SendProblem problem={problem} />
    </div>
  )
}
