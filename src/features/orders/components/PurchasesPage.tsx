// "Minhas compras" (task 4.2): Compras.dc.html from 600 px, ComprasCelular.dc.html below. The artboard
// draws paid orders; the ones waiting for the Pix, expired or cancelled are lines like them [proposal].
import Link from 'next/link'
import { qualityClass, unbrokenName } from '@/features/catalog/domain/card'
import { dateText, isSameDay, timeText } from '@/lib/dates'
import { CrumbArrow } from '@/lib/ui/icons'
import { LineIcon, type LineIconName } from '@/lib/ui/LineIcon'
import { Price } from '@/lib/ui/Price'
import { SkyStars } from '@/lib/ui/SkyStars'
import { Slot } from '@/lib/ui/Slot'
import { orderHref, statusChip, unitsText } from '../domain/order-page'
import type { Purchase } from '../server/order-page'
import { BagIcon } from './icons'

const promises: { icon: LineIconName; title: string; text: string }[] = [
  { icon: 'bookmark', title: 'Pedidos salvos', text: 'Histórico e chat guardados' },
  { icon: 'clock', title: 'Avise em até 24 h', text: 'Pelo chat do pedido' },
  { icon: 'support', title: 'Suporte oficial', text: 'WhatsApp e Discord da loja' },
]

function PurchaseRow({ purchase, now }: { purchase: Purchase; now: string }) {
  const chip = statusChip(purchase.status)
  return (
    <li>
      <Link className="mc-row" href={orderHref(purchase.number, purchase.status)}>
        <span className={`mc-it ${qualityClass(purchase.quality)}`}>
          <Slot size="fl-slot mc-slot" tone="br" src={purchase.image?.thumb} />
          <span className="mc-itx">
            <strong className="mc-name">{unbrokenName(purchase.name)}</strong>
            <span className="mc-sub">
              Pedido {purchase.number}&nbsp;· {unitsText(purchase)}
            </span>
          </span>
        </span>
        <span className="mc-date">
          <span className="mc-k">Data</span>
          {isSameDay(purchase.date, now)
            ? `Hoje, ${timeText(purchase.date)}`
            : dateText(purchase.date)}
        </span>
        <span className="mc-val">
          <span className="mc-k">Valor</span>
          <Price cents={purchase.totalCents} className="mc-pr" />
        </span>
        <span className="mc-st">
          <span className="mc-k">Status</span>
          <span className={`pd-chip ${chip.tone}`.trim()}>
            <i aria-hidden="true" />
            {chip.text}
          </span>
        </span>
        <span className="mc-go" aria-hidden="true">
          <CrumbArrow />
        </span>
      </Link>
    </li>
  )
}

/** The list, or the empty page with the way to the items. */
export function PurchasesPage({ purchases, now }: { purchases: Purchase[]; now: string }) {
  const empty = purchases.length === 0
  return (
    <div className="fl-main">
      <div className="fl-band" aria-hidden="true" />
      <div className="it-wrap">
        <nav className="it-crumb" aria-label="Você está em">
          <Link href="/" className="lnk">
            Início
          </Link>
          <CrumbArrow />
          <span aria-current="page">Minhas compras</span>
        </nav>
        <div className="pd-head mc-head">
          <div>
            <h1 className="fl-h1">Minhas compras</h1>
            {empty ? null : (
              <p className="fl-lead">
                Clique em um pedido para ver o andamento e o chat com o vendedor.
              </p>
            )}
          </div>
          {empty ? null : (
            <p className="mc-count">
              {purchases.length} {purchases.length === 1 ? 'pedido' : 'pedidos'}
            </p>
          )}
        </div>
        <div className="mc-grid">
          <div className="mc-col">
            {empty ? (
              <section className="fl-card mc-empty" aria-labelledby="h-empty">
                <div className="mc-sky">
                  <SkyStars />
                  <span className="mc-seal" aria-hidden="true">
                    <BagIcon />
                  </span>
                </div>
                <div className="mc-emsg">
                  <h2 id="h-empty">Você ainda não comprou nada.</h2>
                  <Link href="/itens" className="btn pd-btn mc-cta">
                    Ver itens à venda
                  </Link>
                </div>
              </section>
            ) : (
              <section className="fl-card mc-list" aria-labelledby="h-list">
                <h2 className="pd-sr" id="h-list">
                  Pedidos
                </h2>
                <div className="mc-cols" aria-hidden="true">
                  <span>Item</span>
                  <span>Data</span>
                  <span>Valor</span>
                  <span>Status</span>
                  <span />
                </div>
                <ul>
                  {purchases.map((purchase) => (
                    <PurchaseRow key={purchase.number} purchase={purchase} now={now} />
                  ))}
                </ul>
              </section>
            )}
          </div>
          <ul className="fl-card mc-trust" aria-label="Sobre os seus pedidos">
            {promises.map((promise) => (
              <li key={promise.title}>
                <span className="mc-si">
                  <LineIcon name={promise.icon} size={22} />
                </span>
                <span>
                  <strong>{promise.title}</strong>
                  <span>{promise.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
