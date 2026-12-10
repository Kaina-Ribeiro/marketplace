// The catalog page (Catalogo.dc.html from 600 px, CatalogoCelular.dc.html below; catalog.css).
import Link from 'next/link'
import { CrumbArrow, SearchIcon } from '@/lib/ui/icons'
import { LeatherFrame } from '@/lib/ui/LeatherFrame'
import { Slot } from '@/lib/ui/Slot'
import { countLabel } from '../domain/card'
import type { CatalogFilters } from '../domain/filters'
import type { CatalogCard } from '../server/cards'
import { CardGrid } from './CardGrid'
import {
  CatalogBar,
  CatalogCategories,
  CatalogPills,
  CatalogProvider,
  CatalogReset,
  CatalogSearch,
} from './CatalogControls'
import { ItemCard } from './ItemCard'

/** The catalog with the list the server read for `filters`. */
export function CatalogView({
  filters,
  categories,
  cards,
}: {
  filters: CatalogFilters
  categories: { slug: string; name: string; icon: string | null }[]
  cards: CatalogCard[]
}) {
  const onlySearch = filters.search !== '' && !filters.category && !filters.quality
  return (
    <CatalogProvider filters={filters}>
      <div className="it-main ct-main">
        <div className="it-band" aria-hidden="true" />
        <div className="it-wrap ct-wrap">
          <nav className="it-crumb" aria-label="Você está em">
            <Link href="/" className="lnk">
              Início
            </Link>
            <CrumbArrow />
            <span aria-current="page">Todos os itens</span>
          </nav>
          <header className="ct-head">
            <div className="ct-title">
              <h1 className="ct-h1">Todos os itens</h1>
              <p className="ct-lead">
                Escolha uma categoria para filtrar.
                <span className="ct-mouse">
                  {' '}
                  Passe o mouse sobre um item para ver qualidade e atributos.
                </span>
              </p>
            </div>
            <CatalogSearch />
          </header>
          {categories.length > 0 ? (
            <div className="kwin ct-cwin">
              <CatalogCategories categories={categories} />
              <LeatherFrame />
            </div>
          ) : null}
          <section id="todos" className="vit ct-vit" aria-label="Itens à venda">
            <CatalogBar />
            <div className="ct-status">
              <span id="contagem" className="vcount" aria-live="polite" tabIndex={-1}>
                {countLabel(cards.length)}
              </span>
              <CatalogPills
                categoryName={
                  categories.find((category) => category.slug === filters.category)?.name ?? null
                }
              />
            </div>
            {cards.length > 0 ? (
              <CardGrid className="ct-grid">
                {cards.map((card) => (
                  <ItemCard key={card.slug} card={card} />
                ))}
              </CardGrid>
            ) : (
              <div className="vempty ct-empty">
                <span className="mt-tray ct-etile" aria-hidden="true">
                  <Slot size="s-card" tone="br">
                    <SearchIcon />
                  </Slot>
                </span>
                <div className="ct-etx">
                  <strong>
                    {onlySearch
                      ? 'Nenhum item com esse nome à venda agora.'
                      : 'Nenhum item desse tipo à venda agora.'}
                  </strong>
                  <span>Os vendedores repõem o estoque toda semana.</span>
                  <CatalogReset />
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </CatalogProvider>
  )
}
