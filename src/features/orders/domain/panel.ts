// The panel's orders (pure): the lists there are, their addresses, and the words about an order that
// the panel prototype draws. What it does not draw is marked [proposal].
import { dateText, dayText, isSameDay, timeText } from '@/lib/dates'
import type { MessageAuthor } from './messages'
import { unitsText } from './order-page'
import type { OrderStatus } from './order-status'

/** The lists of the panel: "Para enviar", "Enviados", the refunds still to make (owner only) and "Todos". */
export const panelViews = ['to_send', 'sent', 'refund_due', 'all'] as const

export type PanelView = (typeof panelViews)[number]

/** The lists with an address: the refunds are on top of "Para enviar". */
export type PanelTab = Exclude<PanelView, 'refund_due'>

/** What the address of a list says. Only "Todos" is searched and comes in pages. */
export type PanelAddress = { view: PanelTab; search: string; pages: number }

const PATH = '/painel'
const tabNames = { sent: 'enviados', all: 'todos' } as const

/** The address of a list: `/painel`, `/painel?ver=todos&busca=rafa`. */
export function panelHref({
  view,
  search = '',
  pages = 1,
}: Pick<PanelAddress, 'view'> & Partial<PanelAddress>): typeof PATH | `${typeof PATH}?${string}` {
  if (view === 'to_send') return PATH
  const params = new URLSearchParams({ ver: tabNames[view] })
  if (search !== '') params.set('busca', search)
  if (pages > 1) params.set('paginas', String(pages))
  return `${PATH}?${params}`
}

/** What an address asks for; anything unknown is the first list and the first page. */
export function panelQueryOf(params: Record<string, string | string[] | undefined>): PanelAddress {
  const view =
    params.ver === tabNames.all ? 'all' : params.ver === tabNames.sent ? 'sent' : 'to_send'
  const { busca, paginas } = params
  if (view !== 'all') return { view, search: '', pages: 1 }
  return {
    view,
    search: typeof busca === 'string' ? busca : '',
    pages: typeof paginas === 'string' && /^[1-9]\d{0,2}$/.test(paginas) ? Number(paginas) : 1,
  }
}

/** Where the panel opens an order. Never prefetch it: opening the chat marks it as read. */
export const panelOrderHref = (number: number): `/painel/pedido/${number}` =>
  `/painel/pedido/${number}`

/** How long: "18 min", "2 h 15"; from a day on, only the days [proposal]. */
export function spanText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60 || ''}`.trim()
  const days = Math.floor(minutes / 1440)
  return days === 1 ? '1 dia' : `${days} dias`
}

/** "pago às 13:58", "pago em 12/11/2026 às 10:02". */
export function paidText(paidAt: string, now: string): string {
  const day = isSameDay(paidAt, now) ? '' : `em ${dateText(paidAt)} `
  return `pago ${day}às ${timeText(paidAt)}`
}

/** What the words about the time need of an order. `PanelOrder` fits. */
type Times = {
  status: OrderStatus
  paidAt: string | null
  shippedAt: string | null
  sendBy: string | null
  late: boolean
}

const MINUTE_MS = 60_000
const minutesBetween = (from: string, to: string) =>
  (new Date(to).getTime() - new Date(from).getTime()) / MINUTE_MS

/** "faltam" and "18 min", or "atrasado" and "12 min". */
function leftText(order: { sendBy: string; late: boolean }, now: string) {
  const left = Math.abs(minutesBetween(now, order.sendBy))
  return order.late
    ? { prefix: 'atrasado', rest: spanText(Math.floor(left)) }
    : { prefix: 'faltam', rest: spanText(Math.ceil(left)) }
}

/** The postmark of a letter: three lines, and how much of the circle is drawn strong (0 to 1). */
export type Stamp = {
  top: string
  main: string
  /** The word before `rest` that a small stamp leaves out ("faltam"); "atrasado" always stays. */
  prefix: string
  rest: string
  part: number
  tone: '' | 'is-late' | 'is-back'
}

/** The stamp of an order that was paid. */
export function stampOf(order: Times, now: string): Stamp {
  const { status, paidAt, shippedAt, sendBy, late } = order
  const whole = { prefix: '', part: 1 }
  const at = (top: string, time: string | null, rest: string, tone: Stamp['tone'] = ''): Stamp => ({
    ...whole,
    top,
    main: time ? timeText(time) : '',
    rest,
    tone,
  })
  const day = (time: string | null) => (time ? dayText(time, now).toLowerCase() : '')
  if (status === 'cancelled') {
    return { ...whole, top: 'Pedido', main: 'cancelado', rest: '', tone: 'is-back' }
  }
  if (status === 'paid_out_of_stock') return at('Pago às', paidAt, 'sem estoque', 'is-back')
  if (status !== 'paid') return at('Enviado às', shippedAt, day(shippedAt))
  if (!sendBy || !paidAt) return at('Pago às', paidAt, day(paidAt))
  const part = minutesBetween(now, sendBy) / minutesBetween(paidAt, sendBy)
  return {
    top: 'Enviar até',
    main: timeText(sendBy),
    ...leftText({ sendBy, late }, now),
    part: Math.min(1, Math.max(0, part)),
    tone: late ? 'is-late' : '',
  }
}

const stateNames: Partial<Record<OrderStatus, string>> = {
  paid: 'Para enviar',
  shipped: 'Enviado no correio do jogo',
  delivered: 'Entregue',
  paid_out_of_stock: 'Pago sem estoque',
  cancelled: 'Cancelado',
}

/** The two lines at the end of a row: of a closed letter in "Para enviar", and of the other lists. */
export function rowWhen(
  order: Times,
  now: string,
  view: PanelView,
): { main: string; rest: string } {
  const { status, paidAt, shippedAt, sendBy, late } = order
  if (view === 'to_send' && sendBy) {
    const { prefix, rest } = leftText({ sendBy, late }, now)
    return { main: `até ${timeText(sendBy)}`, rest: `${prefix} ${rest}` }
  }
  if (status === 'shipped' && shippedAt) {
    const day = dayText(shippedAt, now)
    const isDate = day === dateText(shippedAt)
    return {
      main: timeText(shippedAt),
      rest: `enviado ${isDate ? `em ${day.slice(0, 5)}` : day.toLowerCase()}`,
    }
  }
  const paid = paidAt ? (isSameDay(paidAt, now) ? paidText(paidAt, now) : dateText(paidAt)) : ''
  return { main: stateNames[status] ?? '', rest: paid }
}

type Bought = Parameters<typeof unitsText>[0]

/** "5 pacotes", "1 kit, 3 peças". A number never stays alone at the end of a line. */
export const amountText = (order: Bought): string =>
  unitsText(order).replace(' · ', ', ').replace(/(\d) /g, '$1\u00a0')

/** "5 pacotes", "1 kit": what the question before "enviado" asks about. */
export const unitsOnly = (order: Bought): string => unitsText(order).split(' · ')[0]!

/** What the buyer wrote last and nobody answered: the text, 'photo' for a photo alone, or null. */
export function buyerSaid(
  last: { author: Exclude<MessageAuthor, 'system'>; text: string } | null,
): { text: string } | 'photo' | null {
  if (last?.author !== 'buyer') return null
  return last.text === '' ? 'photo' : { text: last.text }
}

/** The answer 'refused' in words [proposal]: somebody, or the routine, moved the order in between. */
export const goneText = (number: number): string =>
  `O pedido ${number} mudou. Confira como ele está agora.`
