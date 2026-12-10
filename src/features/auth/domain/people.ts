// The people of the store as the owner sees them, and why a change to one is refused.
import type { Role } from './account'

/** One line of "Pessoas". */
export type PersonLine = {
  id: string
  name: string
  /** Null for an account whose provider gave no verified e-mail. */
  email: string | null
  /** "Conta do Discord", "Conta do Google" or "Conta de teste". */
  source: string
  role: Role
  deactivated: boolean
  /** The owner who is looking: the own role and account are changed only by another owner. */
  isYou: boolean
}

/** The roles with their words, in the order of the choice. */
export const ROLE_LABELS: readonly { role: Role; label: string }[] = [
  { role: 'buyer', label: 'Comprador' },
  { role: 'seller', label: 'Vendedora' },
  { role: 'owner', label: 'Dona' },
]

/** Why nothing was changed. `self` also keeps the last owner: whoever asks is an owner, and stays one. */
export type PersonRefusal = 'self'

/** The sentence of a refusal. */
export const personRefusalText: Record<PersonRefusal, string> = {
  self: 'Você não pode mudar a sua própria conta. Peça para outra dona.',
}

const PATH = '/painel/loja/pessoas'

/** What the address of "Pessoas" says: who is looked for, and how many pages are open. */
export type PeopleAddress = { search: string; pages: number }

/** The address of the screen: `/painel/loja/pessoas?busca=beto&paginas=2`. */
export function peopleHref({ search = '', pages = 1 }: Partial<PeopleAddress> = {}):
  typeof PATH | `${typeof PATH}?${string}` {
  const params = new URLSearchParams()
  if (search !== '') params.set('busca', search)
  if (pages > 1) params.set('paginas', String(pages))
  return params.size > 0 ? `${PATH}?${params}` : PATH
}

/** What an address asks for; anything unknown is everybody, from the first page. */
export function peopleQueryOf({
  busca,
  paginas,
}: Record<string, string | string[] | undefined>): PeopleAddress {
  return {
    search: typeof busca === 'string' ? busca : '',
    pages: typeof paginas === 'string' && /^[1-9]\d{0,2}$/.test(paginas) ? Number(paginas) : 1,
  }
}

/** The line under the name: "lumi@marketplace.test, pelo Discord". */
export function contactText({ email, source }: Pick<PersonLine, 'email' | 'source'>): string {
  const by = source.replace('Conta do', 'pelo').replace('Conta de', 'conta de').replaceAll(' ', ' ')
  return email ? `${email}, ${by}` : by.replace(/^./, (letter) => letter.toUpperCase())
}
