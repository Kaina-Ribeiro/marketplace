// One order in the panel (the panel prototype, #pedido and #pedido-dona): the same chat the buyer has, and the
// order's letter.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { panelHref } from '../../domain/panel'
import type { OrderPage } from '../../server/order-page'
import type { PanelOrder } from '../../server/panel'
import { OrderChat } from '../OrderChat'
import { OrderSide } from './OrderSide'

/** The page; `review` goes into the owner's box. */
export function PanelOrderPage({
  order,
  chat,
  review,
}: {
  order: PanelOrder
  chat: OrderPage
  review: ReactNode
}) {
  return (
    <>
      <Link className="pn-back" href={panelHref({ view: 'to_send' })}>
        <PanelIcon name="back" size={18} width={2.2} />
        Pedidos
      </Link>
      <h1 className="pn-h1">Pedido {order.number}</h1>
      <div className="pn-order">
        <OrderSide order={order} now={chat.now} review={review} />
        <OrderChat key={order.number} order={chat} />
      </div>
    </>
  )
}
