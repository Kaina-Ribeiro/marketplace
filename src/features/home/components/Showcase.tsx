'use client'
// "Itens à venda" (#vitrine): every item on sale as a card, filtered by the categories of the kit
// window, 12 at first and "Ver todos os N itens" for the rest (Main.dc.html script). Hovering a
// card opens its attributes window, on the left of the card when it would leave the grid.
//
// The cards come ready from app/page.tsx (features/catalog/components/ItemCard): a feature may
// not import another feature's components. This section only decides which ones show.
import { Fragment, type ReactNode } from 'react'
import { countLabel } from '@/features/catalog/domain/card'
import { PillCloseIcon } from '@/lib/ui/icons'
import { placeTip } from '@/lib/ui/tip-side'
import { ALL, showcaseView } from '../domain/showcase'
import { SHOWCASE_ID, useShowcaseFilter } from './ShowcaseFilter'

/** A rendered card with what the filter needs to know about it. */
export type ShowcaseCard = { slug: string; category: { slug: string }; node: ReactNode }

/** The showcase section. */
export function Showcase({
  cards,
  categoryNames,
}: {
  cards: ShowcaseCard[]
  categoryNames: Record<string, string>
}) {
  const { filter, showAll, clearFilter, revealAll } = useShowcaseFilter()
  const view = showcaseView(cards, filter, showAll)

  return (
    <section id={SHOWCASE_ID} className="vit hm-vit" data-f={filter} data-all={showAll ? '1' : '0'}>
      <div className="vhead">
        <div>
          <h2 className="hm-h2">Itens à venda</h2>
          <p className="hm-sub">
            Escolha uma categoria acima para filtrar.
            <span className="ct-mouse">
              {' '}
              Passe o mouse sobre um item para ver qualidade e atributos.
            </span>
          </p>
        </div>
        <div className="vright">
          <span className="vpill" hidden={filter === ALL}>
            <b>{categoryNames[filter] ?? ''}</b>
            <button
              type="button"
              aria-label="Tirar o filtro e ver todos os itens"
              onClick={clearFilter}
            >
              <PillCloseIcon />
            </button>
          </span>
          <span className="vcount" aria-live="polite">
            {countLabel(view.matching)}
          </span>
        </div>
      </div>
      <div className="vgrid" hidden={view.matching === 0} onMouseOver={placeTip} onFocus={placeTip}>
        {view.items
          .filter((entry) => entry.shown)
          .map(({ card }) => (
            <Fragment key={card.slug}>{card.node}</Fragment>
          ))}
      </div>
      {view.moreButton ? (
        <div className="vmorebar">
          <button type="button" className="vmore" onClick={revealAll}>
            Ver todos os {cards.length} itens
          </button>
        </div>
      ) : null}
      <div className="vempty" hidden={view.matching !== 0}>
        <strong>Nenhum item desse tipo à venda agora.</strong>
        <span>Os vendedores repõem o estoque toda semana.</span>
        <button type="button" className="vchip all" onClick={clearFilter}>
          Ver todos os itens
        </button>
      </div>
    </section>
  )
}
