import 'server-only'

// The answers of /api/orders/<number>/review, where the buyer writes the review of a delivered order.
import { AccessError } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { getCurrentUser } from '@/features/auth/server/session'
import { parseOrderNumber } from '@/features/orders/domain/order-number'
import { readBody } from '@/lib/read-body'
import { isSameOrigin } from '@/lib/same-origin'
import { cleanReview, type OwnReview, type ReviewText } from '../domain/review'
import { createReview, editReview, type ReviewRefusal } from './reviews'

/** More than the longest comment takes, even with every character escaped. */
const MAX_BODY_BYTES = 8_192

const headers = { 'Cache-Control': 'no-store' }
const refuse = (status: number) => new Response(null, { status, headers })
const answer = (review: OwnReview, status: number) => Response.json({ review }, { status, headers })

function parse(body: Buffer): ReviewText | null {
  try {
    return cleanReview(JSON.parse(body.toString()))
  } catch {
    return null
  }
}

async function write(
  request: Request,
  number: string,
  save: (user: User, order: number, text: ReviewText) => Promise<OwnReview | ReviewRefusal>,
  done: number,
): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse(415)
  const user = await getCurrentUser()
  // Before the body is read: nobody without a login makes the server read one.
  if (!user) return refuse(401)
  const body = await readBody(request, MAX_BODY_BYTES)
  if (!body) return refuse(413)
  const text = parse(body)
  if (!text) return refuse(400)
  try {
    // No order has the number 0: what is not a number answers like an order that does not exist.
    const result = await save(user, parseOrderNumber(number) ?? 0, text)
    if (result === 'too_many') return refuse(429)
    if (result === 'missing') return refuse(404)
    return 'exists' in result ? answer(result.exists, 409) : answer(result, done)
  } catch (error) {
    if (error instanceof AccessError) return refuse(error.status)
    throw error
  }
}

/**
 * POST `{ stars, comment }`: 201 `{ review }`; 409 `{ review }` with the one that is already there; 400 for
 * what cannot be a review, 401, 403 for who may not review this order, 429 for too many.
 */
export function postReview(request: Request, number: string): Promise<Response> {
  return write(request, number, createReview, 201)
}

/** PUT `{ stars, comment }` changes it: 200 `{ review }`, 404 when there is none, the rest as in POST. */
export function putReview(request: Request, number: string): Promise<Response> {
  return write(request, number, editReview, 200)
}
