// What the site's header shows of who is visiting: the account, and the way to the panel for who works in the
// store. A live page (src/app/(site)/) reads it on the server; a kept page (src/app/(store)/), the same for
// everyone, asks GET /api/account from the browser (StoreHeader.tsx).
import type { AccountSummary } from '@/features/auth/domain/account'

/** The way to the panel: how many orders wait to be sent, and whether this person also buys here. */
export type PanelLink = { toSend: number; buysToo: boolean }

/** `account` is null for a visitor; `panel` is null for who only buys. */
export type HeaderState = { account: AccountSummary | null; panel: PanelLink | null }

/** The browser's event after the account changed on a kept page ("Sair"): the header asks again. */
export const ACCOUNT_CHANGED = 'marketplace:account-changed'
