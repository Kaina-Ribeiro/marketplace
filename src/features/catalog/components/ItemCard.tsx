// The item card of every grid: the home's showcase, the catalog and the row of other items. Its
// attributes window (class `itip`) opens on hover and keyboard focus.
import Link from 'next/link'
import { formatBRL } from '@/lib/money'
import { MailIcon } from '@/lib/ui/icons'
import { Price } from '@/lib/ui/Price'
import { Slot } from '@/lib/ui/Slot'
import { Star } from '@/lib/ui/Star'
import { Stock } from '@/lib/ui/Stock'
import {
  cardTag,
  qualityClass,
  qualityLabel,
  stockLine,
  tooltipLines,
  unbrokenName,
} from '../domain/card'
import { itemHref } from '../domain/item-page'
import { ratingAverage } from '../domain/numbers'
import type { CatalogCard } from '../server/cards'

/**
 * What a card shows, without its link and its attributes window: the panel draws it alone, to show how an item
 * being edited looks in the shop. Only there may it be sold out.
 */
export function ItemCardFace({ card }: { card: Omit<CatalogCard, 'id' | 'slug'> }) {
  const tag = cardTag(card)
  return (
    <>
      <span className="vr-tile parch">
        <span className="vr-badges">
          <span className="vr-q">
            <i />
            {qualityLabel(card.quality)}
          </span>
          {tag ? <span className="vr-tag">{tag}</span> : null}
        </span>
        {/* The name is written under the picture, in the same link: alt="" says it once (C02). */}
        <Slot size="s-card" tone="br" src={card.image?.thumb} />
      </span>
      <span className="vr-body">
        <span className="of-cat">{card.category.name}</span>
        <strong className="of-name">{unbrokenName(card.name)}</strong>
        <span className="of-seller">
          {card.sellerName ? (
            <span className="av" aria-hidden="true">
              {card.sellerName.charAt(0)}
            </span>
          ) : null}
          <strong>{card.sellerName}</strong>
          {card.rating ? (
            <span className="of-rate">
              <Star /> {ratingAverage(card.rating.average)} ({card.rating.count})
            </span>
          ) : null}
        </span>
        <span className="of-foot">
          <span className="of-price">
            {card.separatePriceCents !== null ? (
              <span className="old">{formatBRL(card.separatePriceCents)}</span>
            ) : null}
            <Price cents={card.priceCents} className="vr-price" />
          </span>
          <span className="of-side">
            <Stock line={stockLine(card.availableStock) ?? { text: 'Esgotado', low: true }} />
            <span className="of-del">
              <MailIcon size={15} />
              Correio do jogo
            </span>
          </span>
        </span>
      </span>
    </>
  )
}

/** One item card, a link to the item's (or kit's) page. */
export function ItemCard({ card }: { card: CatalogCard }) {
  return (
    <Link href={itemHref(card)} className={`icard vr ${qualityClass(card.quality)}`}>
      <ItemCardFace card={card} />
      <span className="itip" role="tooltip">
        <b>{card.name}</b>
        <span className="tq">Qualidade: {qualityLabel(card.quality)}</span>
        {tooltipLines(card).map((line) => (
          <span key={line.label}>
            {line.label}: <em>{line.value}</em>
          </span>
        ))}
        <span className="tf">Vendido por {card.sellerName}. Chega no correio do jogo.</span>
      </span>
    </Link>
  )
}
