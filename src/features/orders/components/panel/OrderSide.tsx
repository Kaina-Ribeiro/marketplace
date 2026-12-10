'use client'
// Beside the chat of an order: its letter, and under it what only the owner sees and does.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatBRL } from '@/lib/money'
import { useToast } from '@/lib/ui/panel/Toast'
import type { PanelOrder } from '../../server/panel'
import { CancelDialog, DeliveredDialog, NickDialog, RefundedDialog } from './dialogs'
import { Letter } from './Letter'

const questions = {
  nick: NickDialog,
  delivered: DeliveredDialog,
  cancel: CancelDialog,
  refunded: RefundedDialog,
} as const

/** "Só a dona vê". `review` is what the buyer said about the item, with its own button. */
function OwnerBox({
  order,
  support,
  review,
}: {
  order: PanelOrder
  support: NonNullable<PanelOrder['support']>
  review: ReactNode
}) {
  const [asking, setAsking] = useState<keyof typeof questions | null>(null)
  const Question = asking && questions[asking]
  const { status } = order
  const live = status === 'paid' || status === 'shipped'
  const toGiveBack = status === 'cancelled' && support.refundDue
  return (
    <section className="pn-own" aria-labelledby="h-own">
      <h2 id="h-own">Só a dona vê</h2>
      <dl>
        {support.buyerEmail ? (
          <div>
            <dt>E-mail do comprador</dt>
            <dd>{support.buyerEmail}</dd>
          </div>
        ) : null}
        <div>
          <dt>Valor pago</dt>
          <dd>{formatBRL(order.totalCents)}</dd>
        </div>
        {status === 'paid' ? (
          <div>
            <dt>Nick errado?</dt>
            <dd>
              <button type="button" className="pn-txt" onClick={() => setAsking('nick')}>
                Corrigir o nick
              </button>
            </dd>
          </div>
        ) : null}
      </dl>
      {review}
      {live || toGiveBack ? (
        <div className="pn-acts">
          {status === 'shipped' ? (
            <button type="button" className="pn-btn2 is-sm" onClick={() => setAsking('delivered')}>
              Marcar como entregue
            </button>
          ) : null}
          <button
            type="button"
            className="pn-btn2 is-sm is-bad"
            onClick={() => setAsking(live ? 'cancel' : 'refunded')}
          >
            {live ? 'Cancelar e devolver o Pix' : 'Já devolvi'}
          </button>
        </div>
      ) : null}
      {Question ? <Question order={order} onClose={() => setAsking(null)} /> : null}
    </section>
  )
}

/** The letter and the owner's box, which the seller does not have (`order.support`). */
export function OrderSide({
  order,
  now,
  review,
}: {
  order: PanelOrder
  now: string
  review: ReactNode
}) {
  const toast = useToast()
  const box = useRef<HTMLElement>(null)
  // A step of the order takes away the button that made it.
  const { status } = order
  const before = useRef(status)
  useEffect(() => {
    if (before.current === status) return
    before.current = status
    if (document.activeElement === document.body) box.current!.focus({ preventScroll: true })
  }, [status])
  return (
    <aside ref={box} tabIndex={-1} aria-label="Carta do pedido">
      <Letter
        order={order}
        now={now}
        alone
        onSent={() => toast({ text: `Pedido ${order.number} enviado para ${order.nick}.` })}
      />
      {order.support ? <OwnerBox order={order} support={order.support} review={review} /> : null}
    </aside>
  )
}
