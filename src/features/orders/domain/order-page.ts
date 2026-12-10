// The words of an order on its own page and in "Minhas compras" (pure). They are the ones of the
// artboards (Pedido, Compras, Pix); what those do not draw is marked [proposal].
import { dateText, hourOf, isSameDay, timeText } from '@/lib/dates'
import { stepTexts } from './messages'
import type { OrderStatus } from './order-status'

/** "Pago no Pix às 14:02."; with the day when it was not today [proposal]. */
export function paidLine(paidAt: string, now: string): string {
  const day = isSameDay(paidAt, now) ? '' : `em ${dateText(paidAt)}, `
  return `Pago no Pix ${day}às ${timeText(paidAt)}.`
}

/** "hoje às 14:02"; with the date on any other day [proposal]. */
export function paymentText(paidAt: string, now: string): string {
  return `${isSameDay(paidAt, now) ? 'hoje' : dateText(paidAt)} às ${timeText(paidAt)}`
}

/** "14:02"; with the date on any other day [proposal]. */
function stepTime(at: string, now: string): string {
  return isSameDay(at, now) ? timeText(at) : `${dateText(at)}, ${timeText(at)}`
}

/** One step of "Andamento do pedido". */
export type ProgressStep = { title: string; note: string; state: 'done' | 'now' | 'next' }

/**
 * The three steps of a paid order, or null for one that is not on this way: not paid, cancelled or
 * without stock. `deliveryTimeText` is the store's own (`deliveryTimeText(settings)`).
 */
export function progressOf(
  order: {
    status: OrderStatus
    paidAt: string | null
    shippedAt: string | null
    deliveredAt: string | null
  },
  now: string,
  deliveryTimeText: string,
): ProgressStep[] | null {
  const { status } = order
  if (status !== 'paid' && status !== 'shipped' && status !== 'delivered') return null
  const step = (title: string, at: string | null, waiting: string, next: boolean): ProgressStep =>
    at
      ? { title, note: stepTime(at, now), state: 'done' }
      : { title, note: waiting, state: next ? 'now' : 'next' }
  return [
    step(stepTexts.paid, order.paidAt, '', false),
    step(stepTexts.shipped, order.shippedAt, 'O vendedor avisa no chat', status === 'paid'),
    step(stepTexts.delivered, order.deliveredAt, deliveryTimeText, status === 'shipped'),
  ]
}

/** The text and the class of the status chip. `Item esgotado` and `Pedido cancelado` are proposals. */
export function statusChip(status: OrderStatus): {
  text: string
  tone: 'is-wait' | 'is-live' | 'is-done' | 'is-off' | ''
} {
  switch (status) {
    case 'awaiting_payment':
      return { text: 'Aguardando pagamento', tone: 'is-wait' }
    case 'paid':
    case 'shipped':
      return { text: stepTexts[status], tone: 'is-live' }
    case 'delivered':
      return { text: stepTexts.delivered, tone: 'is-done' }
    case 'paid_out_of_stock':
      return { text: 'Item esgotado', tone: '' }
    case 'expired':
      return { text: 'Prazo vencido', tone: 'is-off' }
    case 'cancelled':
      return { text: stepTexts.cancelled, tone: 'is-off' }
  }
}

/** Where an order opens: without a payment, the Pix page; else its own page. */
export function orderHref(
  number: number,
  status: OrderStatus,
): `/pedido/${number}` | `/pedido/${number}/pix` {
  return status === 'awaiting_payment' || status === 'expired'
    ? `/pedido/${number}/pix`
    : `/pedido/${number}`
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

/** How much was bought: "1 unidade", "5 pacotes", "1 kit · 3 peças". */
export function unitsText(order: {
  kind: 'item' | 'kit'
  saleUnit: string | null
  quantity: number
  pieces: number
}): string {
  if (order.kind === 'kit') {
    return `${plural(order.quantity, 'kit')} · ${plural(order.pieces, 'peça')}`
  }
  // "pacote com 1.000" is a pack.
  return plural(order.quantity, order.saleUnit?.trim().split(/\s+/)[0] || 'unidade')
}

/** Whether the store answers the chat at this moment: every day, in the store's hours. */
export function isWithinHours(
  now: string,
  hours: { opensAtHour: number; closesAtHour: number },
): boolean {
  const hour = hourOf(now)
  return hour >= hours.opensAtHour && hour < hours.closesAtHour
}
