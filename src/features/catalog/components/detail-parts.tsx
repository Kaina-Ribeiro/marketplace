// The parts the item page and the kit page share, with the words of Item.dc.html and Kit.dc.html.
// "Avaliações" comes from the page (features/reviews); "Perguntas" left v1.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { formatNumber } from '@/lib/number'
import { LineIcon, type LineIconName } from '@/lib/ui/LineIcon'
import { CrumbArrow, InfoIcon, MailIcon } from '@/lib/ui/icons'
import { Star } from '@/lib/ui/Star'
import { Stock } from '@/lib/ui/Stock'
import { qualityLabel, stockLine, unbrokenName, type Quality } from '../domain/card'
import { catalogHref } from '../domain/filters'
import { availableLabel, moreItemsTitle } from '../domain/item-page'
import { ratingAverage, reviewsLabel, salesLabel, type Rating } from '../domain/numbers'
import type { CatalogCard } from '../server/cards'
import type { ItemPage } from '../server/item-page'
import { CardGrid } from './CardGrid'
import { ItemCard } from './ItemCard'
import { BuyLink, QuantityButtons, TotalPrice } from './Quantity'

const SOLD_OUT = 'Os vendedores repõem o estoque toda semana.'

/** What the buy button needs to know. */
type Buyable = Pick<ItemPage, 'slug' | 'availableStock'>

/** "Início > Pérolas". */
export function Crumb({ category }: { category: ItemPage['category'] }) {
  return (
    <nav className="it-crumb" aria-label="Você está em">
      <Link href="/" className="lnk">
        Início
      </Link>
      <CrumbArrow />
      <Link href={catalogHref({ category: category.slug })} className="lnk">
        {category.name}
      </Link>
    </nav>
  )
}

/** The name and the badges: quality, `children` (the level or the pieces), category, delivery. */
export function DetailHead({
  name,
  quality,
  category,
  listLabel,
  children,
}: {
  name: string
  quality: Quality
  category: string
  listLabel: string
  children: ReactNode
}) {
  return (
    <header className="it-head">
      <h1 className="it-name">{unbrokenName(name)}</h1>
      <ul className="it-badges" aria-label={listLabel}>
        <li className="b-q">
          <i />
          {qualityLabel(quality)}
        </li>
        {children}
        <li>
          <LineIcon name="tag" size={16} />
          {category}
        </li>
        <li>
          <MailIcon />
          Correio do jogo
        </li>
      </ul>
    </header>
  )
}

/** The sales of the week, when there is a number, and the units left, in big numbers. */
export function Numbers({
  units,
  weeklySales,
  label,
}: {
  units: number
  weeklySales: number | null
  label: string
}) {
  return (
    <ul className="it-stats" aria-label={label}>
      {weeklySales !== null ? (
        <li>
          <strong>{formatNumber(weeklySales)}</strong>
          <span>{salesLabel(weeklySales)} na semana</span>
        </li>
      ) : null}
      <li>
        <strong>{formatNumber(units)}</strong>
        <span>{availableLabel(units)}</span>
      </li>
    </ul>
  )
}

/** "Em estoque", "Restam 3", "Resta 1"; nothing when sold out. */
export function UnitsLeft({ units }: { units: number }) {
  return <Stock line={stockLine(units)} />
}

/** "★ 5,0 · 21 avaliações" under the price, which goes to "Avaliações"; nothing without a rating. */
export function RatingLine({ rating }: { rating: Rating | null }) {
  if (!rating) return null
  return (
    <a href="#h-rev" className="it-rline">
      <Star /> {ratingAverage(rating.average)} · {reviewsLabel(rating.count)}
    </a>
  )
}

/** The quantity, the total and the buy button; "Esgotado" when there are no units left. */
export function BuyActions({ item, action }: { item: Buyable; action: string }) {
  if (item.availableStock <= 0) {
    return (
      <>
        <button type="button" className="it-off" disabled>
          Esgotado
        </button>
        <p className="it-offmsg">{SOLD_OUT}</p>
      </>
    )
  }
  return (
    <>
      <div className="it-qrow">
        <div className="it-qcol">
          <span className="it-lbl" id="qtd-lbl">
            Quantidade
          </span>
          <QuantityButtons labelId="qtd-lbl" />
        </div>
        <div className="it-tcol" aria-live="polite">
          <span className="it-lbl">Total</span>
          <TotalPrice />
        </div>
      </div>
      <BuyLink slug={item.slug} className="btn btn-cta btn-lg it-cta">
        {action}
      </BuyLink>
    </>
  )
}

/** The bar fixed at the bottom of phones and tablets; `note` is the line over the total. */
export function BuyBar({ item, action, note }: { item: Buyable; action: string; note: ReactNode }) {
  return (
    <div className="it-bar" role="region" aria-label="Comprar">
      {item.availableStock > 0 ? (
        <>
          <div className="it-bt">
            {note}
            <TotalPrice />
          </div>
          <BuyLink slug={item.slug} className="btn btn-cta btn-lg">
            {action}
          </BuyLink>
        </>
      ) : (
        <>
          <span className="it-bmsg">{SOLD_OUT}</span>
          <button type="button" className="it-off" disabled>
            Esgotado
          </button>
        </>
      )}
    </div>
  )
}

/** Level 20, the store's promises and who sells: the end of the buy box. */
export function BuyNotes({ promises, sellerName }: { promises: ReactNode; sellerName: string }) {
  return (
    <>
      <p className="it-aviso" role="note">
        <InfoIcon />
        <span>
          <strong>Antes de comprar:</strong> os itens só chegam em personagens{' '}
          <strong>nível 20 ou mais</strong>.
        </span>
      </p>
      <ul className="it-sure">
        <li>
          <LineIcon name="bolt" size={18} />
          Pix aprovado na hora
        </li>
        {promises}
        <li>
          <LineIcon name="key" size={18} />
          Nunca pedimos senha
        </li>
      </ul>
      <div className="it-mini">
        <SellerAvatar name={sellerName} />
        <div>
          <p className="it-mn">
            Vendido por <strong>{sellerName}</strong>
          </p>
          <p className="it-ms">Baú Estelar</p>
        </div>
      </div>
    </>
  )
}

function SellerAvatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span className={large ? 'it-av lg' : 'it-av'} aria-hidden="true">
      {name.charAt(0)}
      <i />
    </span>
  )
}

/** "Como você recebe"; the delivery time is the store's own (`deliveryTimeText(settings)`). */
export function HowYouReceive({
  deliveryTimeText,
  className,
}: {
  deliveryTimeText: string
  className?: string
}) {
  return (
    <section className={className} aria-labelledby="h-how">
      <h2 className="it-h2" id="h-how">
        Como você recebe
      </h2>
      <ol className={className ? 'it-steps kt-steps' : 'it-steps'}>
        <li>
          <span className="it-n">1</span>
          <div>
            <strong>Pague com Pix</strong>
            <span>QR Code ou copia e cola, aprovado na hora.</span>
          </div>
        </li>
        <li>
          <span className="it-n">2</span>
          <div>
            <strong>Enviado no correio do jogo</strong>
            <span>O vendedor envia e avisa você no chat.</span>
          </div>
        </li>
        <li>
          <span className="it-n">3</span>
          <div>
            <strong>Entregue</strong>
            {deliveryTimeText ? <span>{deliveryTimeText}</span> : null}
          </div>
        </li>
      </ol>
    </section>
  )
}

const STORE_FACTS: { icon: LineIconName; title: string; text: string }[] = [
  { icon: 'bookmark', title: 'Pedidos salvos', text: 'Histórico e chat guardados' },
  { icon: 'clock', title: 'Avise em até 24 h', text: 'Pelo chat do pedido' },
  { icon: 'support', title: 'Suporte oficial', text: 'WhatsApp e Discord da loja' },
  { icon: 'key', title: 'Nunca pedimos senha', text: 'Só o nick do personagem' },
]

/** Who sells, with the store's promises (never a badge or a rating of the seller). */
export function SellerCard({ name }: { name: string }) {
  return (
    <section className="it-seller" aria-labelledby="h-seller">
      <div className="it-sban" aria-hidden="true" />
      <div className="it-sbody">
        <div className="it-sid">
          <SellerAvatar name={name} large />
          <div>
            <h2 className="it-sname" id="h-seller">
              {name}
            </h2>
            <p className="it-ssub">Baú Estelar</p>
          </div>
          <Link href="/itens" className="btn btn-line it-sgo">
            Ver itens da {name}
          </Link>
        </div>
        <ul className="it-trust">
          {STORE_FACTS.map((fact) => (
            <li key={fact.title}>
              <span className="ti">
                <LineIcon name={fact.icon} size={22} />
              </span>
              <div>
                <strong>{fact.title}</strong>
                <span>{fact.text}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The row of other items at the end; nothing when the store has no other item on sale. */
export function MoreItems({
  categoryName,
  cards,
}: {
  categoryName: string | null
  cards: CatalogCard[]
}) {
  if (cards.length === 0) return null
  return (
    <section className="it-mais" aria-labelledby="h-mais">
      <div className="it-wrap">
        <div className="it-mhead">
          <h2 className="sec-title" id="h-mais">
            {moreItemsTitle(categoryName)}
          </h2>
          <Link href="/itens" className="vmore it-vall">
            Ver todos os itens
          </Link>
        </div>
        <CardGrid className="it-more">
          {cards.map((card) => (
            <ItemCard key={card.slug} card={card} />
          ))}
        </CardGrid>
      </div>
    </section>
  )
}
