'use server'

// The buttons of the panel on an order. A server action is a public endpoint: what arrives is checked here,
// who may ask in manage.ts, and Next.js refuses a request of another site. Each one draws the page again,
// also when the order was no longer as the page showed it.
import 'server-only'

import { refresh } from 'next/cache'
import { z } from 'zod'
import type { User } from '@/features/auth/domain/account'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { checkNicks, cleanNick, type NickErrors } from '../domain/checkout'
import {
  cancelOrder,
  deliverAsSupport,
  fixNick,
  refundOrder,
  shipOrder,
  type CancellableStatus,
  type OrderAnswer,
} from './manage'

const orderNumber = z.int32().positive()

/** Runs `change` for the person who is logged in: without a login, to the login; not allowed, the 404 page. */
async function run(change: (user: User | null) => Promise<OrderAnswer>): Promise<OrderAnswer> {
  const answer = await change(await getCurrentUser()).catch((error) =>
    answerAccessError(error, '/painel'),
  )
  refresh()
  return answer
}

/** "Marcar como enviado no correio do jogo": the seller of the order and the owner. */
export async function markShipped(order: number): Promise<OrderAnswer> {
  const number = orderNumber.parse(order)
  return run((user) => shipOrder(user, number))
}

/** "Marcar como entregue", owner only. */
export async function markDelivered(order: number): Promise<OrderAnswer> {
  const number = orderNumber.parse(order)
  return run((user) => deliverAsSupport(user, number))
}

/**
 * "Cancelar o pedido", owner only. `from` is the order's state on the screen; `refunded` is the box "Já
 * devolvi": without it the order goes to the refunds still to make.
 */
export async function cancelPaidOrder(
  order: number,
  from: CancellableStatus,
  refunded: boolean,
): Promise<OrderAnswer> {
  const number = orderNumber.parse(order)
  const seen = z.enum(['paid', 'shipped', 'paid_out_of_stock']).parse(from)
  const given = z.boolean().parse(refunded)
  return run((user) => cancelOrder(user, number, seen, given))
}

/** "Já devolvi", owner only: the Pix was given back by hand. */
export async function markRefunded(order: number): Promise<OrderAnswer> {
  const number = orderNumber.parse(order)
  return run((user) => refundOrder(user, number))
}

/** "Corrigir o nick", owner only: typed twice, with the rules and the words of the checkout. */
export async function correctNick(
  order: number,
  typed: { nick: string; nickAgain: string },
): Promise<{ answer: OrderAnswer } | { errors: NickErrors }> {
  const number = orderNumber.parse(order)
  const { nick, nickAgain } = z.object({ nick: z.string(), nickAgain: z.string() }).parse(typed)
  const errors = checkNicks(nick, nickAgain)
  if (Object.keys(errors).length > 0) return { errors }
  return { answer: await run((user) => fixNick(user, number, cleanNick(nick))) }
}
