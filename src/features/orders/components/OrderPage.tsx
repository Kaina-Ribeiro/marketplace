// The order after the payment, with its chat (task 4.2): Pedido.dc.html from 600 px, PedidoCelular.dc.html
// below. An order that left the way (cancelled, or paid without
// stock) has no artboard: the same page without the progress [proposal].
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CheckIcon, CrumbArrow } from '@/lib/ui/icons'
import { LineIcon } from '@/lib/ui/LineIcon'
import { Price } from '@/lib/ui/Price'
import { paidLine, paymentText, progressOf, statusChip } from '../domain/order-page'
import type { OrderPage as Order } from '../server/order-page'
import { ConfirmReceipt } from './ConfirmReceipt'
import { OrderChat } from './OrderChat'
import { Promises } from './Promises'

const stepClass = { done: 'pd-st is-done', now: 'pd-st is-now', next: 'pd-st' } as const

/** Beside the number in the summary. "Cancelado" is a proposal. */
function summaryState(status: Order['status']): string {
  if (status === 'delivered') return 'Entregue'
  return status === 'cancelled' ? 'Cancelado' : 'Pago'
}

/** The page; `itemCard` is the item as the summary shows it, `review` the buyer's "Avaliar o item". */
export function OrderPage({
  order,
  itemCard,
  review,
}: {
  order: Order
  itemCard: ReactNode
  review: ReactNode
}) {
  const chip = statusChip(order.status)
  const progress = progressOf(order, order.now, order.deliveryTimeText)
  const isBuyer = order.viewer === 'buyer'
  return (
    <div className="fl-main">
      <div className="fl-band" aria-hidden="true" />
      <div className="it-wrap">
        <nav className="it-crumb" aria-label="Você está em">
          {isBuyer ? (
            <Link href="/minhas-compras" className="lnk">
              Minhas compras
            </Link>
          ) : (
            <Link href="/" className="lnk">
              Início
            </Link>
          )}
          <CrumbArrow />
          <span aria-current="page">Pedido {order.number}</span>
        </nav>
        <div className="pd-head">
          <div>
            <h1 className="fl-h1">Pedido {order.number}</h1>
            <p className="fl-lead">
              {order.paidAt ? `${paidLine(order.paidAt, order.now)} ` : null}
              Você acompanha tudo pelo chat do pedido.
            </p>
          </div>
          <p className={`pd-chip ${chip.tone}`.trim()}>
            <i aria-hidden="true" />
            {chip.text}
          </p>
        </div>
        {progress ? (
          <section className="fl-card pd-track" aria-labelledby="h-and">
            <h2 className="pd-h2" id="h-and">
              Andamento do pedido
            </h2>
            <ol className="pd-line">
              {progress.map((step) => (
                <li
                  key={step.title}
                  className={stepClass[step.state]}
                  aria-current={step.state === 'now' ? 'step' : undefined}
                >
                  <span className="pd-dot">
                    <CheckIcon size={16} width={2.6} />
                  </span>
                  <span className="pd-stx">
                    <strong>{step.title}</strong>
                    <small>{step.note}</small>
                  </span>
                </li>
              ))}
            </ol>
            {isBuyer && order.status === 'shipped' ? (
              <ConfirmReceipt order={order.number} nick={order.nick} />
            ) : null}
            {order.status === 'delivered' ? (
              <div className="pd-done-row">
                <p className="pd-okd" role="status">
                  <CheckIcon size={20} width={2.4} />
                  Item entregue no correio
                </p>
                {review}
              </div>
            ) : null}
          </section>
        ) : null}
        <div className="fl-grid pd-grid">
          <OrderChat key={order.number} order={order} />
          <aside className="fl-side pd-side" aria-labelledby="h-sum">
            <div className="fl-sum">
              <h2 className="fl-sh" id="h-sum">
                Pedido {order.number}
                <span>{summaryState(order.status)}</span>
              </h2>
              {itemCard}
              <dl className="fl-rows">
                <div>
                  <dt>Quantidade</dt>
                  <dd>{order.quantity}</dd>
                </div>
                <div>
                  <dt>Nick do personagem</dt>
                  <dd className="px-nick">{order.nick}</dd>
                </div>
                {order.paidAt ? (
                  <div>
                    <dt>Pagamento</dt>
                    <dd>
                      Pix
                      <small>{paymentText(order.paidAt, order.now)}</small>
                    </dd>
                  </div>
                ) : null}
                <div className="fl-total">
                  <dt>Valor pago</dt>
                  <dd>
                    <Price cents={order.totalCents} className="fl-pr" />
                  </dd>
                </div>
              </dl>
            </div>
            <div className="fl-card pd-help">
              <span className="pd-help-i">
                <LineIcon name="clock" size={22} />
              </span>
              <div>
                <strong>Avise em até 24&nbsp;h</strong>
                <p>Se algo der errado, avise pelo chat do pedido.</p>
              </div>
              <Promises />
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
