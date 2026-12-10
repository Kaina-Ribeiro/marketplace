// What a Discord or Google login stores as the person's e-mail.

/** The e-mail columns of a user. */
export type LoginEmail = { email: string; emailVerified: boolean }

/** How every placeholder e-mail ends. */
export const NO_EMAIL_DOMAIN = '@sem-email.invalid'

/**
 * The e-mail to store for a login: the real address only when the provider says it is verified.
 * Otherwise a placeholder that belongs to that one account (`.invalid` never receives mail).
 *
 * Accounts are matched by e-mail (plan, attention point 5), so an address nobody proved to own must
 * not enter that column: it could take over, or block, the account of its real owner. With the
 * placeholder, a Discord account without a verified e-mail is simply an account of its own.
 */
export function loginEmail(
  provider: 'discord' | 'google',
  accountId: string,
  email: string | null | undefined,
  verified: unknown,
): LoginEmail {
  return email && verified === true
    ? { email, emailVerified: true }
    : { email: `${provider}-${accountId}${NO_EMAIL_DOMAIN}`, emailVerified: false }
}
