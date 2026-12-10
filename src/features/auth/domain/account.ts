// The logged-in person, and what the header shows of them.

/** Who the person is in the store (`users.role`). */
export type Role = 'buyer' | 'seller' | 'owner'

/** The logged-in person, for server code. Never send the whole object to the browser. */
export type User = {
  id: string
  name: string
  email: string
  role: Role
}

/** What the header shows. Safe to send to the browser: no id, e-mail or role. */
export type AccountSummary = {
  name: string
  /** First letter of the name, for the round mark of the artboard. */
  initial: string
  /** "Conta do Discord", "Conta do Google" or, for a seed account, "Conta de teste". */
  source: string
}

/** Builds the header's summary from the name and the login providers linked to the account. */
export function accountSummary(name: string, providers: readonly string[]): AccountSummary {
  const source = providers.includes('discord')
    ? 'Conta do Discord'
    : providers.includes('google')
      ? 'Conta do Google'
      : 'Conta de teste'
  return { name, initial: initialOf(name), source }
}

/** The first letter of a name, for its round mark. */
export function initialOf(name: string): string {
  const [initial = ''] = name.trim()
  return initial.toLocaleUpperCase('pt-BR')
}
