// The chat of an order (pure): what may be written, who writes as whom, and the line each step of the
// order leaves in it.
import { isBuyerOfOrder, isSellerOfOrder } from '@/features/auth/domain/access'
import type { Role } from '@/features/auth/domain/account'
import type { OrderStatus } from './order-status'

/** As whom a message was written; the same list as the `message_author` type in Postgres. */
export type MessageAuthor = 'buyer' | 'seller' | 'owner' | 'system'

/** A photo in the chat: where its two sizes are and the pixels of the large one. */
export type ChatPhoto = { thumb: string; full: string; width: number; height: number }

/** One message, as the browser receives it. */
export type ChatMessage = {
  /** Grows along the chat of one order: what `GET ?after=` counts by. */
  id: number
  author: MessageAuthor
  /** Written by the person who is reading. */
  mine: boolean
  /** Empty only with a photo. */
  text: string
  photo: ChatPhoto | null
  /** The key its page made up, only for who wrote it: finds the message among the ones being sent. */
  requestKey: string | null
  /** ISO date, in UTC. */
  createdAt: string
}

/** A message on its way to the server. */
export type NewMessage = { text: string; requestKey: string }

export const MAX_MESSAGE_LENGTH = 1000

/** Something a person can see: not only spaces, invisible characters or controls. */
const visible = /[^\p{C}\p{Z}]/u

/** The text as it is stored, without the spaces at the ends, or null when it cannot be sent. */
export function cleanMessage(typed: unknown): string | null {
  if (typeof typed !== 'string') return null
  const text = typed.trim()
  // Postgres has no way to store a NUL in a text.
  if (text.length > MAX_MESSAGE_LENGTH || text.includes('\0') || !visible.test(text)) return null
  return text
}

/** What goes with a photo, as it is stored: a text like any other, or nothing. Null when it cannot be sent. */
export function cleanCaption(typed: unknown): string | null {
  return typeof typed === 'string' && !visible.test(typed) ? '' : cleanMessage(typed)
}

/** As whom this person, who may see the order, writes in its chat. */
export function authorOf(
  user: { id: string; role: Role },
  order: { buyerId: string; sellerUserId: string | null },
): Exclude<MessageAuthor, 'system'> {
  if (isBuyerOfOrder(user, order)) return 'buyer'
  return isSellerOfOrder(user, order) ? 'seller' : 'owner'
}

/**
 * The line each step leaves in the chat. The first three and the expiry are the prototype's words
 * (`Pedido` and `Pix` artboards); the other two are proposals.
 */
export const stepTexts: Record<Exclude<OrderStatus, 'awaiting_payment'>, string> = {
  paid: 'Pix aprovado',
  shipped: 'Enviado no correio do jogo',
  delivered: 'Entregue',
  expired: 'O prazo para pagar acabou',
  paid_out_of_stock: 'O Pix chegou depois do prazo e o item já tinha esgotado',
  cancelled: 'Pedido cancelado',
}

/** The line of an order the buyer never confirmed [proposal]. */
export function autoDeliveredText(days: number): string {
  return `Entregue automaticamente, ${days} ${days === 1 ? 'dia' : 'dias'} depois do envio`
}

/** The line of a Pix the owner gave back [proposal]. */
export const refundedText = 'Pix devolvido'

/** The line of a nick the owner corrected [proposal]. The old one stays readable: the chat is the evidence. */
export function nickFixedText(from: string, to: string): string {
  return `Nick corrigido de ${from} para ${to}`
}

const badSteps: readonly string[] = [
  stepTexts.expired,
  stepTexts.paid_out_of_stock,
  stepTexts.cancelled,
]

/** Whether a step's line has the green tick of the artboard. */
export function isGoodStep(text: string): boolean {
  return !badSteps.includes(text)
}

/** Several lists as one, oldest first and each message once. */
export function mergeMessages(...lists: ChatMessage[][]): ChatMessage[] {
  const byId = new Map(lists.flat().map((message) => [message.id, message]))
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

/**
 * What to send in `?after=`: the last id of the lists that have no holes, which are the ones the server
 * answered to "everything after". Never include what a POST answered: another person's message with a
 * lower id may not have been read yet.
 */
export function lastId(...lists: ChatMessage[][]): number {
  return Math.max(0, ...lists.flat().map((message) => message.id))
}
