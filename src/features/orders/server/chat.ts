import 'server-only'

// The answers of /api/orders/<number>/messages and /api/orders/<number>/photos. The page asks every few
// seconds for what came after the last message it has, so the chat needs no connection that stays open.
import { z } from 'zod'
import { AccessError } from '@/features/auth/domain/access'
import { getCurrentUser } from '@/features/auth/server/session'
import {
  CHAT_PHOTO_MAX_BYTES,
  CHAT_PHOTO_SIZES,
  type ChatPhotoSize,
} from '@/features/media/domain/chat-photos'
import { ImageError } from '@/features/media/domain/images'
import { readChatPhoto } from '@/features/media/server/chat-photos'
import { readBody } from '@/lib/read-body'
import { isSameOrigin } from '@/lib/same-origin'
import { cleanCaption, cleanMessage, type NewMessage } from '../domain/messages'
import { parseOrderNumber } from '../domain/order-number'
import { askToSendPhoto, getMessages, photoKeyOf, sendMessage, sendPhoto } from './messages'

/** The id of a message, in an address. */
const messageId = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().max(2 ** 31 - 1))

const requestKey = z.uuid()

/** What a page sends, or null when it cannot be a message. */
function parseMessage(body: unknown): NewMessage | null {
  const sent = body as { text?: unknown; requestKey?: unknown } | null
  const text = cleanMessage(sent?.text)
  const key = requestKey.safeParse(sent?.requestKey)
  return text !== null && key.success ? { text, requestKey: key.data } : null
}

function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString())
  } catch {
    return null
  }
}

/** More than the longest message takes, even with every character escaped. */
const MAX_BODY_BYTES = 16_384

const json = (body: object, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const refuse = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

/** Runs `answer` with the order's number; a refused access is its bare status, 401 or 403. */
async function answerFor(
  number: string,
  answer: (number: number) => Promise<Response>,
): Promise<Response> {
  try {
    // No order has the number 0: what is not a number answers like an order that does not exist.
    return await answer(parseOrderNumber(number) ?? 0)
  } catch (error) {
    if (error instanceof AccessError) return refuse(error.status)
    throw error
  }
}

/** GET: `{ messages, now }`, the ones after `?after=<id>`, oldest first, and the server's clock. */
export function readChat(request: Request, number: string): Promise<Response> {
  return answerFor(number, async (order) => {
    const user = await getCurrentUser()
    if (!user) return refuse(401)
    // The last message the page has; without one, the whole chat.
    const after = messageId.safeParse(new URL(request.url).searchParams.get('after') ?? '0')
    if (!after.success) return refuse(400)
    const messages = await getMessages(user, order, after.data)
    return json({ messages, now: new Date().toISOString() }, 200)
  })
}

/**
 * POST `{ text, requestKey }`: 201 `{ message }`, 400 for what cannot be sent, 429 for too many. The page
 * makes up the key (uuid), one per message: the same key again answers the first message.
 */
export function writeChat(request: Request, number: string): Promise<Response> {
  return answerFor(number, async (order) => {
    if (!isSameOrigin(request)) return refuse(403)
    if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse(415)
    const user = await getCurrentUser()
    // Before the body is read: nobody without a login makes the server read one.
    if (!user) return refuse(401)
    const body = await readBody(request, MAX_BODY_BYTES)
    if (!body) return refuse(413)
    const sent = parseMessage(parseJson(body))
    if (!sent) return refuse(400)
    const message = await sendMessage(user, order, sent)
    return message ? json({ message }, 201) : refuse(429)
  })
}

/** The photo, and around it the longest text and what the form itself takes. */
const MAX_FORM_BYTES = CHAT_PHOTO_MAX_BYTES + MAX_BODY_BYTES

/** The status of each reason a photo is refused for. */
const refusedPhoto = { too_large: 413, unsupported_type: 415, invalid_image: 422 } as const

/**
 * POST a form with `photo` (a file) and `text` (may be empty), and the message's key in the
 * `Idempotency-Key` header: 201 `{ message }`, 413, 415 or 422 for a photo that cannot be sent, 429 for too
 * many. Everything that can refuse it comes before the photo is received, so the key is not in the form.
 */
export function writePhoto(request: Request, number: string): Promise<Response> {
  return answerFor(number, async (order) => {
    if (!isSameOrigin(request)) return refuse(403)
    const type = request.headers.get('content-type') ?? ''
    if (!type.startsWith('multipart/form-data')) return refuse(415)
    const user = await getCurrentUser()
    if (!user) return refuse(401)
    const key = requestKey.safeParse(request.headers.get('idempotency-key'))
    if (!key.success) return refuse(400)
    const answer = await askToSendPhoto(user, order, key.data)
    if (answer === 'too_many') return refuse(429)
    if (answer !== 'go') return json({ message: answer }, 201)

    const body = await readBody(request, MAX_FORM_BYTES)
    if (!body) return refuse(413)
    const form = await new Response(new Uint8Array(body), { headers: { 'content-type': type } })
      .formData()
      .catch(() => null)
    const photo = form?.get('photo')
    const text = cleanCaption(form?.get('text') ?? '')
    if (!(photo instanceof File) || text === null) return refuse(400)
    try {
      const file = Buffer.from(await photo.arrayBuffer())
      const message = await sendPhoto(user, order, { text, requestKey: key.data }, file)
      return json({ message }, 201)
    } catch (error) {
      if (error instanceof ImageError) return refuse(refusedPhoto[error.reason])
      throw error
    }
  })
}

/**
 * GET one size of the photo of a message, for who may read the chat. The browser may keep it, but asks
 * again each time it shows it (304), so it is not shown to who no longer may see it; nobody in between keeps it.
 */
export function readPhoto(
  request: Request,
  { number, id, size }: { number: string; id: string; size: string },
): Promise<Response> {
  return answerFor(number, async (order) => {
    const user = await getCurrentUser()
    if (!user) return refuse(401)
    const message = messageId.safeParse(id)
    const key = await photoKeyOf(user, order, message.success ? message.data : 0)
    if (!key || !Object.hasOwn(CHAT_PHOTO_SIZES, size)) return refuse(404)
    // A message never changes its photo.
    const headers = { 'Cache-Control': 'private, no-cache', ETag: `"${id}-${size}"` }
    if (request.headers.get('if-none-match') === headers.ETag) {
      return new Response(null, { status: 304, headers })
    }
    const photo = await readChatPhoto(key, size as ChatPhotoSize)
    if (!photo) return refuse(404)
    return new Response(photo.body, { headers: { ...headers, 'Content-Type': 'image/webp' } })
  })
}
