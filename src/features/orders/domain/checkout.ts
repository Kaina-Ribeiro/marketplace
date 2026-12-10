// The checkout form (pure): what it asks for, the words of each error and its address. The page runs
// these rules while the person types and the server action runs them again on what arrives.
import { formAlert } from '@/lib/form-alert'

/** What the form asks for, as typed. */
export type CheckoutForm = { nick: string; nickAgain: string; level20: boolean; terms: boolean }

/** The sentence under each field that needs attention; empty when the form is right. */
export type CheckoutErrors = Partial<Record<keyof CheckoutForm, string>>

/** Far above any game nick: only stops someone from storing a whole text as a nick. */
export const MAX_NICK_LENGTH = 60

/** Spaces around the nick, also the ones JavaScript's trim() leaves and the database refuses. */
const spacesAround = /^[\s\u0085᠎]+|[\s\u0085᠎]+$/g

/** The nick as it is compared and stored: as typed, without the spaces at the ends. */
export function cleanNick(typed: string): string {
  return typed.replace(spacesAround, '')
}

/** The sentences under the two fields of the nick. */
export type NickErrors = Pick<CheckoutErrors, 'nick' | 'nickAgain'>

/** What is wrong with a nick typed twice. Compared exactly: capitals and accents count. */
export function checkNicks(typed: string, typedAgain: string): NickErrors {
  const errors: NickErrors = {}
  const nick = cleanNick(typed)
  const again = cleanNick(typedAgain)
  if (nick === '' || nick.length > MAX_NICK_LENGTH || /\p{Cc}/u.test(nick)) {
    errors.nick = 'Digite o nick do personagem.'
  } else if (again === '') {
    errors.nickAgain = 'Digite o nick de novo, igual ao de cima.'
  } else if (nick !== again) {
    errors.nickAgain = 'Os dois nicks precisam ser iguais.'
  }
  return errors
}

/** What is wrong with the form. */
export function checkForm(form: CheckoutForm): CheckoutErrors {
  const errors: CheckoutErrors = checkNicks(form.nick, form.nickAgain)
  if (!form.level20) errors.level20 = 'Confirme o nível do personagem para continuar.'
  if (!form.terms) errors.terms = 'Aceite os termos de compra para continuar.'
  return errors
}

/** The line over the button that counts the errors, or null without any. */
export function alertText(errors: CheckoutErrors): string | null {
  return formAlert(errors, 'pagar')
}

/** A quantity from the address or the form: a whole number from 1 up, or null. */
export function parseQuantity(value: unknown): number | null {
  return typeof value === 'string' && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null
}

/** The checkout of an item or kit, with the quantity when it is not 1. */
export function checkoutHref(
  slug: string,
  quantity: number,
): `/comprar/${string}` | `/comprar/${string}?${string}` {
  return quantity === 1 ? `/comprar/${slug}` : `/comprar/${slug}?qtd=${quantity}`
}
