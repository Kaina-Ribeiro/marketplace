'use client'
// "Pix a devolver", only for the owner: a notice over the pile, so it never looks like a letter to send.
import Link from 'next/link'
import { useState } from 'react'
import { unbrokenName } from '@/features/catalog/domain/card'
import { formatBRL } from '@/lib/money'
import { panelOrderHref } from '../../domain/panel'
import type { PanelOrder } from '../../server/panel'
import { CancelDialog, RefundedDialog } from './dialogs'
import { OrderSlot } from './OrderFace'

/** One order whose Pix has to go back. One that was already cancelled is a proposal. */
export function RefundCard({ order }: { order: PanelOrder }) {
  const [asking, setAsking] = useState(false)
  const cancelled = order.status === 'cancelled'
  const Question = cancelled ? RefundedDialog : CancelDialog
  return (
    <section className="pn-refund" aria-label={`Pix para devolver, pedido ${order.number}`}>
      <OrderSlot order={order} />
      <div>
        <h2>
          Devolva {formatBRL(order.totalCents)} para {order.buyerName}
        </h2>
        <p>
          {cancelled
            ? 'O pedido foi cancelado e o Pix ainda não voltou.'
            : `O Pix caiu depois de vencer, e ${unbrokenName(order.name)} já tinha acabado.`}{' '}
          <Link href={panelOrderHref(order.number)}>Ver o pedido {order.number}</Link>
        </p>
      </div>
      <button type="button" className="pn-btn2 is-bad" onClick={() => setAsking(true)}>
        {cancelled ? 'Já devolvi' : 'Cancelar e devolver o Pix'}
      </button>
      {asking ? <Question order={order} onClose={() => setAsking(false)} /> : null}
    </section>
  )
}
