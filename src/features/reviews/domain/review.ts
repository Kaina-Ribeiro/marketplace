// The review of an order (pure): what may be written, and the words of Pedido.dc.html and Item.dc.html.

/** What a person writes: 1 to 5 stars and, if they want, a comment. */
export type ReviewText = { stars: number; comment: string | null }

/** A review as anybody sees it on the item's page. `author` is publicName(), never an e-mail. */
export type PublicReview = ReviewText & { author: string; createdAt: string }

/** The review of the person reading, on the order's page. */
export type OwnReview = PublicReview & {
  /** False once the owner hid it: only who wrote it still sees it. */
  visible: boolean
}

export const MAX_STARS = 5
export const MAX_COMMENT_LENGTH = 500

/** Something a person can see: not only spaces, invisible characters or controls. */
const visible = /[^\p{C}\p{Z}]/u
const email = /\S@\S+\.\S/

/** The comment as it is stored; null when there is nothing in it, undefined when it cannot be stored. */
function cleanComment(typed: unknown): string | null | undefined {
  if (typed === undefined || typed === null) return null
  // Postgres has no way to store a NUL in a text.
  if (typeof typed !== 'string' || typed.includes('\0')) return undefined
  if (!visible.test(typed)) return null
  const text = typed
    .replace(/\r\n?/g, '\n')
    .replace(/\n[^\S\n]*(?:\n[^\S\n]*)+/g, '\n\n')
    .trim()
  return text.length > MAX_COMMENT_LENGTH ? undefined : text
}

/** What a page sent, as it is stored, or null when it cannot be a review. */
export function cleanReview(body: unknown): ReviewText | null {
  if (typeof body !== 'object' || body === null) return null
  const { stars, comment: typed } = body as { stars?: unknown; comment?: unknown }
  const comment = cleanComment(typed)
  if (typeof stars !== 'number' || !Number.isInteger(stars) || comment === undefined) return null
  return stars >= 1 && stars <= MAX_STARS ? { stars, comment } : null
}

/** Whether both say the same thing. */
export function isSameReview(a: ReviewText, b: ReviewText): boolean {
  return a.stars === b.stars && a.comment === b.comment
}

/**
 * The name beside a review, which anybody can read. A Discord account shows its display name, as in the
 * artboards; a Google one brings the person's real name, so it shows "Maria S." [proposal]. "Comprador"
 * stands in for an account whose name is an e-mail [proposal].
 */
export function publicName(name: string, hasGoogle: boolean): string {
  const words = name.trim().split(/\s+/)
  if (!words[0] || email.test(name)) return 'Comprador'
  if (!hasGoogle) return words.join(' ')
  const last = words.length > 1 ? [...words.at(-1)!][0]!.toUpperCase() : null
  return last ? `${words[0]} ${last}.` : words[0]
}

/** What a row of stars means: "5 de 5 estrelas". */
export function starsLabel(stars: number): string {
  return `${stars} de ${MAX_STARS} estrelas`
}

/** One star to choose: "4 estrelas de 5". */
export function starsPickLabel(stars: number): string {
  return `${stars} ${stars === 1 ? 'estrela' : 'estrelas'} de ${MAX_STARS}`
}

/** The stars of a review: the lit ones and the others. */
export function starRow(stars: number): { on: string; off: string } {
  return { on: '★'.repeat(stars), off: '★'.repeat(MAX_STARS - stars) }
}
