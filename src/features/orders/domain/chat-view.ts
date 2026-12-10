// What the chat shows (pure): the messages the server has and the ones this page is still sending, in days
// and groups.
import { dayText, isSameDay } from '@/lib/dates'
import {
  mergeMessages,
  type ChatMessage,
  type ChatPhoto,
  type MessageAuthor,
  type NewMessage,
} from './messages'

type Pixels = { width: number; height: number }

/** A photo still in this browser: its address here, or null while its file is looked for. */
export type LocalPhoto = Pixels & { url: string | null }

/** A message this page sent. `sent` is the server's answer; `problem` is why it did not go. */
export type Outgoing = NewMessage & {
  photo: LocalPhoto | null
  problem: string | null
  sent: ChatMessage | null
}

/** A photo as the chat draws it; without an address, only its place. */
export type ShownPhoto = ChatPhoto | (Pixels & { thumb: null; full: null })

export type ShownMessage = {
  /** The same from the first moment on the screen until the server has it. */
  key: string
  text: string
  photo: ShownPhoto | null
  createdAt: string
  state: 'sent' | 'sending' | 'failed'
  problem: string | null
}

/** Messages in a row of the same person; a step of the order is alone in its group. */
export type ChatGroup = { author: MessageAuthor; mine: boolean; messages: ShownMessage[] }

export type ChatDay = { label: string; groups: ChatGroup[] }

/** How long between two messages of the same person until the second one starts a new group. */
const GROUP_MS = 5 * 60_000

const shownPhoto = ({ url, ...pixels }: LocalPhoto): ShownPhoto =>
  url ? { ...pixels, thumb: url, full: url } : { ...pixels, thumb: null, full: null }

type Line = ShownMessage & { author: MessageAuthor; mine: boolean }

/**
 * Every message once, also when the server has it and this page does not know yet (its answer was lost, or
 * a poll was faster). The ones on their way come last, at the time `now`, written by `viewer`.
 */
function linesOf(
  messages: ChatMessage[],
  outbox: Outgoing[],
  viewer: MessageAuthor,
  now: string,
): Line[] {
  const keys = new Set(messages.map((message) => message.requestKey))
  // The photo this page sent is already here: it is not downloaded, nor drawn again, once it arrives.
  const photoOf = ({ photo, requestKey }: ChatMessage) => {
    const here = outbox.find((outgoing) => outgoing.requestKey === requestKey)?.photo
    return photo && here?.url ? shownPhoto(here) : photo
  }
  return [
    ...messages.map((message) => ({
      key: message.requestKey ?? String(message.id),
      author: message.author,
      mine: message.mine,
      text: message.text,
      photo: photoOf(message),
      createdAt: message.createdAt,
      state: 'sent' as const,
      problem: null,
    })),
    ...outbox
      .filter((outgoing) => !keys.has(outgoing.requestKey))
      .map((outgoing) => ({
        key: outgoing.requestKey,
        author: viewer,
        mine: true,
        text: outgoing.text,
        photo: outgoing.photo && shownPhoto(outgoing.photo),
        createdAt: now,
        state: outgoing.problem === null ? ('sending' as const) : ('failed' as const),
        problem: outgoing.problem,
      })),
  ]
}

function continues(group: ChatGroup, line: Line): boolean {
  const last = group.messages.at(-1)!
  return (
    line.author !== 'system' &&
    line.author === group.author &&
    line.mine === group.mine &&
    // "Tentar de novo" and "Descartar" are under the message they speak of.
    last.state !== 'failed' &&
    Date.parse(line.createdAt) - Date.parse(last.createdAt) < GROUP_MS
  )
}

/** The whole chat. `messages` are the ones of the server, oldest first; `viewer` is who is reading. */
export function chatDays(
  messages: ChatMessage[],
  outbox: Outgoing[],
  viewer: MessageAuthor,
  now: string,
): ChatDay[] {
  const answered = outbox.flatMap(({ sent }) => (sent ? [sent] : []))
  const days: (ChatDay & { date: string })[] = []
  for (const line of linesOf(mergeMessages(messages, answered), outbox, viewer, now)) {
    let day = days.at(-1)
    if (!day || !isSameDay(day.date, line.createdAt)) {
      day = { date: line.createdAt, label: dayText(line.createdAt, now), groups: [] }
      days.push(day)
    }
    const { author, mine, ...message } = line
    const group = day.groups.at(-1)
    if (group && continues(group, line)) group.messages.push(message)
    else day.groups.push({ author, mine, messages: [message] })
  }
  return days.map(({ label, groups }) => ({ label, groups }))
}

/** The room a photo may have in the conversation, from the least to the most, in pixels of the page. */
const ROOM = { width: [180, 260], height: [100, 300] } as const

const between = (value: number, [least, most]: readonly [number, number]) =>
  Math.round(Math.min(most, Math.max(least, value)))

/** How big a photo is drawn in the conversation: whole, unless it is very tall or very wide. */
export function photoRoom(photo: Pixels): Pixels {
  const ratio = photo.width / photo.height
  const width = between(ROOM.height[1] * ratio, ROOM.width)
  return { width, height: between(width / ratio, ROOM.height) }
}
