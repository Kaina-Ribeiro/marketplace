// "Pedidos" of the panel (the panel prototype, #pedidos and #pedidos-dona). What has no drawing is marked
// [proposal].
import Link from 'next/link'
import { MoreLink } from '@/lib/ui/panel/MoreLink'
import { PanelSearch } from '@/lib/ui/panel/PanelSearch'
import { MAX_NICK_LENGTH } from '../../domain/checkout'
import { panelHref, type PanelAddress } from '../../domain/panel'
import type { PanelCounts, PanelOrder } from '../../server/panel'
import { LetterPile } from './LetterPile'
import { OrderRow } from './OrderFace'
import { RefundCard } from './RefundCard'

/** The lists, with the number of the ones where something has to be done. */
const tabs = [
  { view: 'to_send', label: 'Para enviar', count: 'toSend' },
  { view: 'sent', label: 'Enviados', count: 'sent' },
  { view: 'all', label: 'Todos', count: null },
] as const

/** What a list says when it is empty [proposal]; "Para enviar" is in LetterPile. */
function Empty({ view, search }: PanelAddress) {
  if (search !== '') return <p className="pn-none">Nenhum pedido com esse nick ou número.</p>
  return (
    <div className="pn-empty">
      {view === 'sent' ? (
        <>
          <strong>Nenhum pedido enviado agora.</strong>
          <p>
            Quando você marcar um pedido como enviado, ele aparece aqui até o comprador confirmar.
          </p>
        </>
      ) : (
        <strong>Nenhum pedido ainda.</strong>
      )}
    </div>
  )
}

/** What the search found, for who does not see the list change. */
function foundText(count: number, more: boolean): string {
  if (more) return `Mais de ${count} pedidos`
  return count === 1 ? '1 pedido' : `${count} pedidos`
}

/** The screen: tabs, the search of "Todos" and the list. `refunds` are on top of "Para enviar". */
export function OrdersPanel({
  address,
  counts,
  orders,
  more,
  refunds,
  autoConfirmDays,
  now,
}: {
  address: PanelAddress
  counts: PanelCounts
  orders: PanelOrder[]
  more: boolean
  refunds: PanelOrder[]
  /** Null while there are no settings. */
  autoConfirmDays: number | null
  now: string
}) {
  const { view, search } = address
  return (
    <>
      <h1 className="pn-h1">Pedidos</h1>
      <div className="pn-filter">
        <nav className="pn-tabs" aria-label="Mostrar">
          {tabs.map((tab) => (
            <Link
              key={tab.view}
              className="pn-tab"
              href={panelHref({ view: tab.view })}
              scroll={false}
              aria-current={tab.view === view ? 'page' : undefined}
            >
              {tab.label} {tab.count ? <b>{counts[tab.count]}</b> : null}
            </Link>
          ))}
        </nav>
        {/* After the tabs, so none of them moves from under the finger. */}
        {view === 'all' ? (
          <PanelSearch
            search={search}
            path={panelHref({ view: 'all' })}
            label="Buscar pedido"
            placeholder="Nick ou número do pedido"
            maxLength={MAX_NICK_LENGTH}
          />
        ) : null}
      </div>
      {view === 'to_send' ? (
        <>
          {refunds.map((order) => (
            <RefundCard key={order.number} order={order} />
          ))}
          <LetterPile orders={orders} now={now} />
        </>
      ) : (
        <>
          {view === 'sent' && orders.length > 0 && autoConfirmDays !== null ? (
            <p className="pn-lead pn-auto">
              Falta o comprador confirmar. Depois de {autoConfirmDays} dias o pedido vira entregue
              sozinho.
            </p>
          ) : null}
          {orders.length > 0 ? (
            <div className="pn-list">
              <ul>
                {orders.map((order) => (
                  <OrderRow key={order.number} order={order} now={now} view={view} />
                ))}
              </ul>
            </div>
          ) : (
            <Empty {...address} />
          )}
          {view === 'all' ? (
            <>
              <p className="sr-only" role="status">
                {search === '' ? '' : foundText(orders.length, more)}
              </p>
              <MoreLink
                count={orders.length}
                href={more ? panelHref({ ...address, pages: address.pages + 1 }) : null}
                rows=".pn-list .pn-next"
              >
                Mostrar mais pedidos
              </MoreLink>
            </>
          ) : null}
        </>
      )}
    </>
  )
}
