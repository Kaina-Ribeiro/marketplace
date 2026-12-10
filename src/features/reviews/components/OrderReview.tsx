'use client'
// "Avaliar o item" of a delivered order (Pedido.dc.html): the link beside "Item entregue no correio", the
// form, and the thanks with the review as the item's page shows it. Changing it has no artboard [proposal].
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { storeChangedHere } from '@/lib/fresh-pages'
import { Star } from '@/lib/ui/Star'
import { WarningIcon } from '@/lib/ui/icons'
import { useAboveKeyboard } from '@/lib/ui/use-above-keyboard'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import {
  cleanReview,
  isSameReview,
  MAX_COMMENT_LENGTH,
  MAX_STARS,
  starsPickLabel,
  type OwnReview,
  type ReviewText,
} from '../domain/review'
import type { ReviewBox } from '../server/reviews'
import { ReviewEntry } from './parts'

const FAILED = 'Não deu para enviar. Confira a internet e tente de novo.'
const TOO_MANY = 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
const NO_STARS = 'Escolha de 1 a 5 estrelas.'
const ALREADY = 'Este pedido já tem uma avaliação. Salve para trocar pela nova.'
const TIMEOUT_MS = 15_000
/** The form says how long the comment is when this many characters are left. */
const NEAR_THE_END = 100

/** The link, the form or the thanks, inside `pd-done-row`. */
export function OrderReview({ order, box, now }: { order: number; box: ReviewBox; now: string }) {
  // What this page saved, until the server draws the page again.
  const [saved, setSaved] = useState<OwnReview | null>(null)
  const [open, setOpen] = useState(false)
  const review = saved ?? box.review
  const thanks = useRef<HTMLDivElement>(null)
  const link = useRef<HTMLButtonElement>(null)
  const [focus, setFocus] = useState<'thanks' | 'link' | null>(null)

  // What had the focus went away with the form.
  useEffect(() => {
    if (focus === 'thanks') thanks.current?.focus()
    if (focus === 'link') link.current?.focus()
  }, [focus])

  if (open) {
    return (
      <div className="pd-rwrap">
        <ReviewForm
          order={order}
          itemName={box.itemName}
          review={review}
          onSaved={(review) => {
            setSaved(review)
            setOpen(false)
            setFocus('thanks')
          }}
          onFound={setSaved}
          onCancel={() => {
            setOpen(false)
            setFocus('link')
          }}
        />
      </div>
    )
  }
  const start = () => {
    setFocus(null)
    setOpen(true)
  }
  if (!review) {
    return (
      <button type="button" className="pd-rlink" onClick={start}>
        <Star />
        <span>Avaliar o item</span>
      </button>
    )
  }
  return (
    <div className="pd-rwrap">
      <div className="pd-rdone" ref={thanks} tabIndex={-1}>
        <p className="pd-rthx">
          {review.visible ? (
            <>
              <strong>Obrigado pela avaliação!</strong> Ela aparece em{' '}
              {box.itemHref ? <Link href={`${box.itemHref}#h-rev`}>Avaliações</Link> : 'Avaliações'}
              , na página do item.
            </>
          ) : (
            <>
              <strong>A loja escondeu esta avaliação.</strong> Ela não aparece na página do item.
            </>
          )}
        </p>
        <div className="it-rev">
          <ReviewEntry review={review} now={now} />
        </div>
        <button type="button" className="pd-rlink" ref={link} onClick={start}>
          Editar avaliação
        </button>
      </div>
    </div>
  )
}

function Problem({ text }: { text: string }) {
  return (
    <p className="pd-err" id="pd-rerr" role="alert">
      <WarningIcon />
      {text}
    </p>
  )
}

/** Writes the review, or changes `review`. */
function ReviewForm({
  order,
  itemName,
  review,
  onSaved,
  onFound,
  onCancel,
}: {
  order: number
  itemName: string
  review: OwnReview | null
  onSaved: (review: OwnReview) => void
  /** The order already had one, written elsewhere: this form changes it now. */
  onFound: (review: OwnReview) => void
  onCancel: () => void
}) {
  const router = useRouter()
  const [stars, setStars] = useState(review?.stars ?? 0)
  const [comment, setComment] = useState(review?.comment ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const firstStar = useRef<HTMLInputElement>(null)
  const isLong = comment.length >= MAX_COMMENT_LENGTH - NEAR_THE_END

  useEffect(() => firstStar.current?.focus(), [])
  useAboveKeyboard(form)
  useTypedEarly(form)

  async function send(text: ReviewText) {
    const response = await fetch(`/api/orders/${order}/review`, {
      method: review ? 'PUT' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(text),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    // The login ended: the server sends this page to it and back.
    if (response.status === 401) router.refresh()
    if (response.status === 429) return setProblem(TOO_MANY)
    if (!response.ok && response.status !== 409) return setProblem(FAILED)
    const { review: stored } = (await response.json()) as { review: OwnReview }
    // A 409 with the same words is the answer of a first try that got lost.
    if (response.ok || isSameReview(stored, text)) {
      onSaved(stored)
      // The item's page shows it: the browser's copy of that page is now old.
      storeChangedHere()
      router.refresh()
    } else {
      onFound(stored)
      setProblem(ALREADY)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (sending) return
    const text = cleanReview({ stars, comment })
    if (!text) {
      setProblem(NO_STARS)
      return firstStar.current?.focus()
    }
    setProblem(null)
    setSending(true)
    await send(text).catch(() => setProblem(FAILED))
    setSending(false)
  }

  const missing = problem === NO_STARS
  return (
    <form ref={form} className="pd-rate" aria-labelledby="h-rate" onSubmit={submit} noValidate>
      <p className="pd-rate-h" id="h-rate">
        {review ? 'Editar avaliação' : 'Avaliar o item'}
        <span>{itemName}</span>
      </p>
      <div
        className="pd-stars"
        role="radiogroup"
        aria-label="Estrelas"
        aria-required="true"
        aria-invalid={missing}
        aria-describedby={missing ? 'pd-rerr' : undefined}
      >
        {Array.from({ length: MAX_STARS }, (_, index) => index + 1).map((value) => (
          <label key={value} className={value <= stars ? 'pd-star is-on' : 'pd-star'}>
            <input
              type="radio"
              name="stars"
              className="pd-sr"
              value={value}
              checked={value === stars}
              aria-label={starsPickLabel(value)}
              ref={value === (stars || 1) ? firstStar : undefined}
              onChange={() => {
                setStars(value)
                if (missing) setProblem(null)
              }}
            />
            <span aria-hidden="true">★</span>
          </label>
        ))}
        <span className="pd-rnote" aria-hidden="true">
          {stars ? `${stars} de ${MAX_STARS}` : ''}
        </span>
      </div>
      {missing ? <Problem text={problem} /> : null}
      <label className="pd-sr" htmlFor="pd-rt">
        Comentário
      </label>
      <textarea
        id="pd-rt"
        className="pd-rta"
        rows={2}
        maxLength={MAX_COMMENT_LENGTH}
        placeholder="Conte como foi (se quiser)"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        aria-describedby={isLong ? 'pd-rleft' : undefined}
      />
      {isLong ? (
        <p className="pd-rleft" id="pd-rleft">
          {comment.length} de {MAX_COMMENT_LENGTH} caracteres
        </p>
      ) : null}
      {problem && !missing ? <Problem text={problem} /> : null}
      <div className="pd-ract">
        <button
          type="submit"
          className={stars ? 'btn pd-btn pd-btn-s' : 'btn pd-btn pd-btn-s is-off'}
          aria-disabled={sending || undefined}
        >
          {sending ? 'Enviando…' : review ? 'Salvar avaliação' : 'Enviar avaliação'}
        </button>
        {review ? (
          <button type="button" className="pd-rlink" onClick={onCancel}>
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  )
}
