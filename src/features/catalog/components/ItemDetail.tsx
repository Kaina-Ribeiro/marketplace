// The item page (Item.dc.html from 600 px, ItemCelular.dc.html below; item-page.css).
import type { ReactNode } from 'react'
import { MailIcon } from '@/lib/ui/icons'
import { LeatherFrame } from '@/lib/ui/LeatherFrame'
import { Price } from '@/lib/ui/Price'
import { Slot } from '@/lib/ui/Slot'
import { priceNote, qualityClass, qualityLabel } from '../domain/card'
import { attributeRows, qualityLine } from '../domain/item-page'
import type { CatalogCard } from '../server/cards'
import type { ItemPage } from '../server/item-page'
import { AttributeRows } from './AttributeRows'
import {
  BuyActions,
  BuyBar,
  BuyNotes,
  Crumb,
  DetailHead,
  HowYouReceive,
  MoreItems,
  Numbers,
  RatingLine,
  SellerCard,
  UnitsLeft,
} from './detail-parts'
import { QuantityProvider } from './Quantity'

const ACTION = 'Comprar agora'

/** The whole page of one item; `reviews` is "Avaliações", `more` the row of other items at the end. */
export function ItemDetail({
  item,
  more,
  reviews,
  deliveryTimeText,
}: {
  item: ItemPage
  more: { categoryName: string | null; cards: CatalogCard[] }
  reviews: ReactNode
  deliveryTimeText: string
}) {
  const art =
    `Arte do item ${item.name}, qualidade ${qualityLabel(item.quality)}` +
    (item.level === null ? '' : `, nível ${item.level}`)
  return (
    <QuantityProvider unitCents={item.priceCents} max={item.availableStock}>
      <div className={`it-main ${qualityClass(item.quality)}`}>
        <div className="it-band" aria-hidden="true" />
        <div className="it-wrap">
          <Crumb category={item.category} />
          <div className="it-layout">
            <DetailHead
              name={item.name}
              quality={item.quality}
              category={item.category.name}
              listLabel="Sobre o item"
            >
              {item.level === null ? null : <li className="b-lv">Nv. {item.level}</li>}
            </DetailHead>
            <div className="it-stage kwin">
              <div className="it-parch" role="img" aria-label={art}>
                <span className="it-ring r1" aria-hidden="true" />
                <span className="it-ring r2" aria-hidden="true" />
                <span className="it-floor" aria-hidden="true" />
                <Slot size="it-slot" tone="br" src={item.image?.full} first />
              </div>
              <LeatherFrame />
            </div>
            <Numbers
              units={item.availableStock}
              weeklySales={item.weeklySales}
              label="Números do item"
            />
            <aside className="it-rail" aria-label="Comprar">
              <div className="it-buy">
                <div className="it-prow">
                  <Price cents={item.priceCents} />
                  <UnitsLeft units={item.availableStock} />
                </div>
                <p className="it-unit">{priceNote(item.saleUnit)}</p>
                <RatingLine rating={item.rating} />
                <BuyActions item={item} action={ACTION} />
                <BuyNotes
                  promises={
                    <li>
                      <MailIcon />
                      Chega no correio do jogo
                    </li>
                  }
                  sellerName={item.sellerName}
                />
              </div>
            </aside>
            <div className="it-pair">
              <section aria-labelledby="h-attr">
                <h2 className="it-h2" id="h-attr">
                  Atributos
                </h2>
                <div className="at at-ficha">
                  <div className="at-head">
                    <Slot size="at-slot" tone="br" src={item.image?.thumb} />
                    <div>
                      <b className="at-name">{item.name}</b>
                      <span className="at-ql">
                        <i />
                        {qualityLine(item.quality, item.level)}
                      </span>
                    </div>
                  </div>
                  <AttributeRows rows={attributeRows(item)} />
                  <p className="at-foot">
                    Vendido por {item.sellerName}. Chega no correio do jogo.
                  </p>
                </div>
              </section>
              <HowYouReceive deliveryTimeText={deliveryTimeText} />
            </div>
            <SellerCard name={item.sellerName} />
            {reviews}
          </div>
        </div>
        <MoreItems {...more} />
      </div>
      <BuyBar item={item} action={ACTION} note={<span>Total</span>} />
    </QuantityProvider>
  )
}
