import 'server-only'

// Who the header shows (features/shell/domain/header.ts): read from the session of this request.
import { rolesThat } from '@/features/auth/domain/access'
import { getAccountSummary, getCurrentUser } from '@/features/auth/server/session'
import { getPanelCounts } from '@/features/orders/server/panel'
import type { HeaderState, PanelLink } from '../domain/header'

/** The way to the panel of who may open it, or null. */
async function panelLink(): Promise<PanelLink | null> {
  const user = await getCurrentUser()
  const may = (roles: readonly string[]) => user !== null && roles.includes(user.role)
  if (!may(rolesThat.usePanel)) return null
  return { toSend: (await getPanelCounts(user)).toSend, buysToo: may(rolesThat.createOrders) }
}

/** The account and the way to the panel of who makes this request; nulls for a visitor. */
export async function getHeaderState(): Promise<HeaderState> {
  const [account, panel] = await Promise.all([getAccountSummary(), panelLink()])
  return { account, panel }
}
