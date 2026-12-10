// The order waiting for the Pix, and past its time: Pix.dc.html from 600 px, PixCelular.dc.html below.
// Only what needs no charge (task 3.3). Task 3.4 adds the QR Code, the code to copy, "Pix aprovado" and
// "Gerar novo Pix", and the sentences that speak of them.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { LineIcon } from '@/lib/ui/LineIcon'
import { Price } from '@/lib/ui/Price'
import { PurchaseSteps } from '@/lib/ui/PurchaseSteps'
import type { PixPage as Order } from '../server/queries'
import { Countdown } from './Countdown'
import { BackIcon, ClockIcon } from './icons'
import { Promises } from './Promises'

/** The page; `itemCard` is the item as the summary shows it. */
export function PixPage({ order, itemCard }: { order: Order; itemCard: ReactNode }) {
  // The routine that expires orders runs every minute; on screen the time ends on the second.
  const late = order.secondsLeft === 0
  return (
    <div className="fl-main">
      <div className="fl-band" aria-hidden="true" />
      <div className="it-wrap">
        <PurchaseSteps now={3} />
        <div className="fl-grid px-grid">
          <div className="px-main">
            {late ? (
              <section className="fl-card px-card px-done px-late" aria-labelledby="h-late">
                <div className="px-msg" role="alert">
                  <span className="px-seal px-old" aria-hidden="true">
                    <ClockIcon />
                  </span>
                  <h1 className="fl-h1" id="h-late">
                    O prazo para pagar acabou
                  </h1>
                  <div className="px-acts">
                    <Link href={order.itemPath} className="btn btn-line px-back">
                      <BackIcon />
                      Voltar ao item
                    </Link>
                  </div>
                </div>
              </section>
            ) : (
              <section className="fl-card px-card" aria-labelledby="h-pix">
                <div className="px-top mt-night">
                  <div>
                    <p className="px-status" role="status">
                      <i aria-hidden="true" />
                      Aguardando pagamento
                    </p>
                    <h1 className="fl-h1 px-h1" id="h-pix">
                      Pague com Pix
                    </h1>
                  </div>
                  <div className="px-amt">
                    <span>Valor</span>
                    <Price cents={order.totalCents} className="px-pr" />
                  </div>
                </div>
                <div className="px-timer">
                  <LineIcon name="clock" size={24} />
                  <span>
                    Pague em até <Countdown order={order.number} seconds={order.secondsLeft} />
                  </span>
                </div>
              </section>
            )}
          </div>
          <aside className="fl-side px-side" aria-labelledby="h-sum">
            <div className="fl-sum">
              <h2 className="fl-sh" id="h-sum">
                Pedido {order.number}
                <span>{late ? 'Prazo vencido' : 'Aguardando Pix'}</span>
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
                <div className="fl-total">
                  <dt>Total</dt>
                  <dd>
                    <Price cents={order.totalCents} className="fl-pr" />
                  </dd>
                </div>
              </dl>
              <p className="px-note">
                Depois do Pix aprovado, o vendedor envia o item pelo correio do jogo, no nick que
                você informou.
              </p>
              <Promises chat />
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
