'use server'

// "Pagar com Pix" of the checkout and "Confirmar que recebi" of the order. A server action is a public endpoint: everything the form brings is
// checked here again, and the price and the total never come from it.
import 'server-only'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, requireRole } from '@/features/auth/server/session'
import { getSettings } from '@/features/settings/server/queries'
import { formatBRL } from '@/lib/money'
import { hit } from '@/lib/rate-limit'
import {
  alertText,
  checkForm,
  checkoutHref,
  cleanNick,
  parseQuantity,
  type CheckoutErrors,
  type CheckoutForm,
} from '../domain/checkout'
import { pauseText } from '../domain/unpaid'
import { deliverOrder } from './deliver'
import { createOrder, type OrderResult } from './create-order'
import { placeOrderLimit } from './limits'

/** What the form shows after a purchase that did not happen. */
export type CheckoutAnswer = { errors: CheckoutErrors; alert: string | null }

/** The fields the page fills in by itself. A wrong one never comes from the page: it is an error. */
const pageFields = z.object({
  item: z.string().min(1).max(200),
  qtd: z.string().transform(parseQuantity).pipe(z.number()),
  chave: z.uuid(),
})

const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '')

/** Creates the order and goes to its Pix page; otherwise says what is wrong. */
export async function placeOrder(
  _previous: CheckoutAnswer | null,
  data: FormData,
): Promise<CheckoutAnswer> {
  const { item: slug, qtd: quantity, chave } = pageFields.parse(Object.fromEntries(data))
  const path = checkoutHref(slug, quantity)
  const user = await getCurrentUser()
  try {
    requireRole(user, rolesThat.createOrders)
  } catch (error) {
    answerAccessError(error, path)
  }

  const settings = await getSettings()
  const termsVersion = settings?.termsVersion ?? null
  const form: CheckoutForm = {
    nick: text(data.get('nick')),
    nickAgain: text(data.get('nick2')),
    level20: data.has('nivel'),
    // The box carries the version it was ticked for. While the store has none, createOrder says so.
    terms: termsVersion === null || text(data.get('termos')) === String(termsVersion),
  }
  const errors = checkForm(form)
  if (Object.keys(errors).length > 0) {
    // The page may have been drawn with older terms.
    if (errors.terms) refresh()
    return { errors, alert: alertText(errors) }
  }

  if (!(await hit(placeOrderLimit, user!.id))) {
    return refuse('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.')
  }
  const result = await createOrder(user, {
    slug,
    quantity,
    nick: cleanNick(form.nick),
    termsVersion: termsVersion ?? 0,
    checkoutKey: chave,
  }).catch((error) => answerAccessError(error, path))
  if ('number' in result) redirect(`/pedido/${result.number}/pix`)

  // Whatever refused it (stock, price, terms) is newer than the page: draw it again.
  refresh()
  return refuse(refusalText(result, settings?.minOrderCents ?? 0))
}

/** "Confirmar que recebi". Whatever the order's state is after it, the page shows it. */
export async function confirmReceipt(order: number): Promise<void> {
  const number = z.int32().positive().parse(order)
  await deliverOrder(await getCurrentUser(), number).catch((error) =>
    answerAccessError(error, `/pedido/${number}`),
  )
  refresh()
}

const refuse = (alert: string): CheckoutAnswer => ({ errors: {}, alert })

/** The sentence over the button. Only "acabou de esgotar" is the plan's; the others are proposals. */
function refusalText(
  result: Exclude<OrderResult, { number: number }>,
  minOrderCents: number,
): string {
  switch (result.refusal) {
    case 'soldOut':
      return 'Esse item acabou de esgotar.'
    case 'notEnough':
      return 'Não há mais essa quantidade em estoque.'
    case 'belowMinimum':
      return `O pedido mínimo é ${formatBRL(minOrderCents)}.`
    case 'tooManyUnpaid':
      return 'Você já tem um pedido aguardando o Pix. Pague esse Pix ou espere o prazo acabar.'
    case 'tooManyExpired':
      return pauseText(result.until, new Date())
    case 'termsChanged':
      return 'Aceite os termos de compra para continuar.'
    case 'closed':
      return 'A loja ainda não está recebendo pedidos.'
  }
}
