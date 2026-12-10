// The kit page (Kit.dc.html from 600 px, KitCelular.dc.html below; item-page.css + kit-page.css).
// The scene is the home's, with its approved animation (KitScene, kit.css).
import { Fragment, type ReactNode } from 'react'
import { formatBRL } from '@/lib/money'
import { MailIcon, PlusIcon } from '@/lib/ui/icons'
import { KitStage } from '@/lib/ui/KitStage'
import { LeatherFrame } from '@/lib/ui/LeatherFrame'
import { Price } from '@/lib/ui/Price'
import { Slot } from '@/lib/ui/Slot'
import { joinPt, pieceRoleLabel, qualityClass } from '../domain/card'
import { attributeRows, qualityLine } from '../domain/item-page'
import { pieceWell } from '../domain/piece-picture'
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
import { KitScene } from './KitScene'
import { QuantityProvider, TotalSaving } from './Quantity'

const ACTION = 'Comprar o kit'

/** The whole page of one kit; `reviews` is "Avaliações", `more` the row of other items at the end. */
export function KitDetail({
  kit,
  more,
  reviews,
  deliveryTimeText,
}: {
  kit: ItemPage
  more: { categoryName: string | null; cards: CatalogCard[] }
  reviews: ReactNode
  deliveryTimeText: string
}) {
  const count = kit.pieces.length
  const roles = kit.pieces.map((piece) => pieceRoleLabel(piece.role))
  const separate = kit.separatePriceCents ?? 0
  const saving = separate - kit.priceCents
  return (
    <QuantityProvider unitCents={kit.priceCents} max={kit.availableStock}>
      <div className={`it-main ${qualityClass(kit.quality)}`}>
        <div className="it-band" aria-hidden="true" />
        <div className="it-wrap">
          <Crumb category={kit.category} />
          <div className="it-layout kt-layout">
            <DetailHead
              name={kit.name}
              quality={kit.quality}
              category={kit.category.name}
              listLabel="Sobre o kit"
            >
              <li className="b-lv">{count} peças</li>
            </DetailHead>
            <div
              className="kwin kt-stage"
              role="img"
              aria-label={`Animação do kit: ${joinPt(roles)} se juntam no ${kit.name}`}
            >
              <KitStage className="kitb kit1 kwood kt-kitb">
                <div className="k-grid" aria-hidden="true" />
                <div className="k-light kt-light" aria-hidden="true" />
                <KitScene kit={kit} fit="kt-fit" first />
              </KitStage>
              <LeatherFrame />
            </div>
            <Numbers
              units={kit.availableStock}
              weeklySales={kit.weeklySales}
              label="Números do kit"
            />
            <aside className="it-rail" aria-label="Comprar">
              <div className="it-buy">
                <span className="kt-tag">Kit com {count} peças, um pedido só</span>
                <div className="kt-prices">
                  {saving > 0 ? (
                    <span className="kt-was">
                      <span>Separado</span>
                      <s>{formatBRL(separate)}</s>
                    </span>
                  ) : null}
                  <span className="kt-now">
                    <span>No kit</span>
                    <Price cents={kit.priceCents} />
                  </span>
                </div>
                <div className="kt-erow">
                  {saving > 0 ? (
                    <span className="kt-eco">Você economiza {formatBRL(saving)}</span>
                  ) : null}
                  <UnitsLeft units={kit.availableStock} />
                </div>
                <p className="it-unit">o kit inteiro, à vista no Pix</p>
                <RatingLine rating={kit.rating} />
                <BuyActions item={kit} action={ACTION} />
                <BuyNotes
                  promises={
                    <li>
                      <MailIcon />
                      As {count} peças chegam no correio do jogo
                    </li>
                  }
                  sellerName={kit.sellerName}
                />
              </div>
            </aside>
            <section className="kt-pieces" aria-labelledby="h-pecas">
              <div className="kt-phead">
                <h2 className="it-h2" id="h-pecas">
                  O que vem no kit
                </h2>
                <p className="kt-psum">
                  {roles.map((role, index) => (
                    <Fragment key={kit.pieces[index]!.id}>
                      {index > 0 ? <PlusIcon size={16} /> : null}
                      <span>{role}</span>
                    </Fragment>
                  ))}
                </p>
              </div>
              <ol className="kt-pgrid">
                {kit.pieces.map((piece, index) => (
                  <li
                    key={piece.id}
                    className={`at at-ficha kt-piece ${qualityClass(piece.quality)}`}
                  >
                    <span className="kt-pn" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="at-head">
                      <Slot
                        size="at-slot kt-pslot"
                        tone="br"
                        well={pieceWell(piece.role, piece.image, kit.image)}
                      />
                      <div>
                        <b className="at-name">{piece.name}</b>
                        <span className="at-ql">
                          <i />
                          {qualityLine(piece.quality, piece.level)}
                        </span>
                      </div>
                    </div>
                    <AttributeRows rows={attributeRows(piece)} />
                  </li>
                ))}
              </ol>
              <p className="kt-pfoot">
                Vendido por {kit.sellerName}. As {count} peças chegam juntas no correio do jogo, num
                pedido só.
              </p>
            </section>
            <HowYouReceive deliveryTimeText={deliveryTimeText} className="kt-how" />
            <SellerCard name={kit.sellerName} />
            {reviews}
          </div>
        </div>
        <MoreItems {...more} />
      </div>
      <BuyBar
        item={kit}
        action={ACTION}
        note={saving > 0 ? <TotalSaving cents={saving} /> : <span>Total</span>}
      />
    </QuantityProvider>
  )
}
