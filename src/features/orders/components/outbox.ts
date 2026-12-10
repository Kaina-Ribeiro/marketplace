'use client'
// The messages this browser tab sent in the chat of an order. Each one is on the screen from the moment it
// is sent and stays there until the server has it or the person gives it up. It lives outside the page, so
// leaving the order does not lose it, and in the tab's storage, so reloading (or logging in again) does
// not either: sending a message again with the same key never makes a second one. The file of a photo is
// kept apart, in ./photo-store.ts, until it is sent or given up.
import { useSyncExternalStore } from 'react'
import type { LocalPhoto, Outgoing } from '../domain/chat-view'
import { cleanCaption, cleanMessage, type ChatMessage, type NewMessage } from '../domain/messages'
import { dropPhoto, findPhoto, keepPhoto } from './photo-store'
import type { PhotoDraft } from './use-photo-draft'

/** Why a message was not sent [proposal], in the words of the checkout and the login. */
const FAILED = 'Não deu para enviar. Confira a internet e tente de novo.'
const TOO_MANY = 'Muitas mensagens seguidas. Espere um minuto e tente de novo.'
const TOO_MANY_PHOTOS = 'Muitas fotos seguidas. Espere alguns minutos e tente de novo.'
const REFUSED = 'Essa foto não abriu. Descarte e mande outra, em JPEG, PNG ou WebP.'
const GONE = 'Essa foto não está mais neste aparelho. Descarte e mande de novo.'
/** A message without an answer is given up after this; a photo has the time of a slow phone line. */
const TIMEOUT_MS = 15_000
const PHOTO_TIMEOUT_MS = 120_000

const NOTHING: Outgoing[] = []
const boxes = new Map<string, Outgoing[]>()
/** One message at a time, so they arrive in the order in which they were written. */
const queues = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** What is kept of a message: the address of a photo is only good until the page is left. */
type Kept = NewMessage & { photo?: Omit<LocalPhoto, 'url'> }

/** What was not sent when the page was left. It may have arrived: the key says so when it goes again. */
function restore(box: string): Outgoing[] {
  try {
    const kept = JSON.parse(sessionStorage.getItem(box) ?? '[]') as Kept[]
    return kept
      .filter(({ text, requestKey, photo }) => {
        const clean = photo ? cleanCaption : cleanMessage
        return clean(text) !== null && Boolean(requestKey)
      })
      .map(({ text, requestKey, photo }) => {
        if (photo) void showAgain(box, requestKey, photo)
        const place = photo ? { ...photo, url: null } : null
        return { text, requestKey, photo: place, problem: FAILED, sent: null }
      })
  } catch {
    return NOTHING
  }
}

/** Finds the file of a photo again, after the page was loaded again. */
async function showAgain(box: string, requestKey: string, photo: Omit<LocalPhoto, 'url'>) {
  const file = await findPhoto(requestKey)
  if (file) change(box, requestKey, { photo: { ...photo, url: URL.createObjectURL(file) } })
  else change(box, requestKey, { problem: GONE })
}

function read(box: string): Outgoing[] {
  let list = boxes.get(box)
  if (!list) boxes.set(box, (list = restore(box)))
  return list
}

function write(box: string, list: Outgoing[]) {
  boxes.set(box, list)
  try {
    const waiting = list.filter((message) => !message.sent)
    if (waiting.length === 0) sessionStorage.removeItem(box)
    else {
      const kept = waiting.map(({ text, requestKey, photo }): Kept => {
        if (!photo) return { text, requestKey }
        return { text, requestKey, photo: { width: photo.width, height: photo.height } }
      })
      sessionStorage.setItem(box, JSON.stringify(kept))
    }
  } catch {
    // A browser that keeps nothing: the message is still on the screen.
  }
  listeners.forEach((listener) => listener())
}

const change = (box: string, requestKey: string, with_: Partial<Outgoing>) =>
  write(
    box,
    read(box).map((message) =>
      message.requestKey === requestKey ? { ...message, ...with_ } : message,
    ),
  )

/** The answer to a message, or why it did not go. */
async function post(
  url: string,
  init: RequestInit,
  timeout: number,
  problems: Record<number, string>,
): Promise<Partial<Outgoing>> {
  try {
    const signal = AbortSignal.timeout(timeout)
    const response = await fetch(url, { ...init, method: 'POST', signal })
    if (response.status !== 201) return { problem: problems[response.status] ?? FAILED }
    return { sent: ((await response.json()) as { message: ChatMessage }).message }
  } catch {
    return { problem: FAILED }
  }
}

function postText(order: number, { text, requestKey }: NewMessage) {
  const headers = { 'content-type': 'application/json' }
  const body = JSON.stringify({ text, requestKey })
  const url = `/api/orders/${order}/messages`
  return post(url, { headers, body }, TIMEOUT_MS, { 429: TOO_MANY })
}

async function postPhoto(order: number, { text, requestKey }: NewMessage) {
  const file = await findPhoto(requestKey)
  if (!file) return { problem: GONE }
  const headers = { 'idempotency-key': requestKey }
  const body = new FormData()
  body.set('text', text)
  body.set('photo', file, 'photo')
  const url = `/api/orders/${order}/photos`
  const problems = { 413: REFUSED, 415: REFUSED, 422: REFUSED, 429: TOO_MANY_PHOTOS }
  const answer = await post(url, { headers, body }, PHOTO_TIMEOUT_MS, problems)
  if (answer.sent) dropPhoto(requestKey)
  return answer
}

/** The outbox of this order for who is reading it: two people may use the same tab, one after the other. */
export function useOutbox(order: number, userId: string) {
  const box = `chat:${order}:${userId}`
  const outbox = useSyncExternalStore(
    subscribe,
    () => read(box),
    () => NOTHING,
  )

  function deliver(message: Outgoing) {
    const before = queues.get(box) ?? Promise.resolve()
    const send = message.photo ? postPhoto : postText
    queues.set(
      box,
      before.then(async () => change(box, message.requestKey, await send(order, message))),
    )
  }

  return {
    outbox,
    /** The photo is the outbox's from here on: it gives back its address. */
    send(text: string, draft: PhotoDraft | null) {
      const requestKey = crypto.randomUUID()
      if (draft) keepPhoto(requestKey, draft.file)
      const photo = draft && { url: draft.url, width: draft.width, height: draft.height }
      const message = { text, requestKey, photo, problem: null, sent: null }
      write(box, [...read(box), message])
      deliver(message)
    },
    retry(requestKey: string) {
      const message = read(box).find((one) => one.requestKey === requestKey)
      if (!message?.problem) return
      change(box, requestKey, { problem: null })
      deliver(message)
    },
    discard(requestKey: string) {
      const message = read(box).find((one) => one.requestKey === requestKey)
      if (message?.photo) dropPhoto(requestKey)
      if (message?.photo?.url) URL.revokeObjectURL(message.photo.url)
      write(
        box,
        read(box).filter((one) => one !== message),
      )
    },
  }
}
