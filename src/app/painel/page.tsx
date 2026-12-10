// "Pedidos" of the panel: what the seller and the owner send, with the nick and the time that is left. The
// seller sees the orders of her own items, the owner all of them and the Pix to give back.
import { isOwner, rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { OrdersPanel } from '@/features/orders/components/panel/OrdersPanel'
import { panelHref, panelQueryOf } from '@/features/orders/domain/panel'
import { getPanelCounts, getPanelOrders } from '@/features/orders/server/panel'
import { getSettings } from '@/features/settings/server/queries'
import { KeepFresh } from '@/lib/ui/panel/KeepFresh'

// The template of layout.tsx is for the addresses under this one.
export const generateMetadata = () =>
  titleFor(rolesThat.usePanel, { absolute: 'Pedidos | Painel do Baú Estelar' })

/** The orders, in the list the address asks for. */
export default async function PanelOrdersPage({ searchParams }: PageProps<'/painel'>) {
  const address = panelQueryOf(await searchParams)
  const user = await getCurrentUser()
  const counts = await getPanelCounts(user).catch((error) =>
    answerAccessError(error, panelHref(address)),
  )
  const refundDue = address.view === 'to_send' && counts.refundDue > 0 && user && isOwner(user)
  const [list, refunds, settings] = await Promise.all([
    getPanelOrders(user, address),
    refundDue ? getPanelOrders(user, { view: 'refund_due' }) : null,
    getSettings(),
  ])
  return (
    <>
      <OrdersPanel
        address={address}
        counts={counts}
        {...list}
        refunds={refunds?.orders ?? []}
        autoConfirmDays={settings?.autoConfirmDays ?? null}
      />
      <KeepFresh now={list.now} />
    </>
  )
}
