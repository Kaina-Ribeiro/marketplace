'use client'
// The parchment of categories inside the kit window (#cats). Each category is a toggle button
// (aria-pressed) that filters the showcase below; the others fade while one is on (kit.css,
// `.kparch.has-f`). On phones the row scrolls sideways with snap (home.css).
import type { HomeCategory } from '@/features/catalog/server/home'
import { ALL } from '../domain/showcase'
import { useShowcaseFilter } from './ShowcaseFilter'

/** The "Categorias" panel. */
export function CategoryButtons({
  categories,
  withKit,
}: {
  categories: HomeCategory[]
  withKit: boolean
}) {
  const { filter, pickCategory } = useShowcaseFilter()
  return (
    <div className={`kcat kparch${filter !== ALL ? ' has-f' : ''}${withKit ? '' : ' hm-nokit'}`}>
      <div className="hm-cat-h">
        <strong>Categorias</strong>
        <span>Escolha o tipo de item e veja o estoque</span>
      </div>
      <div className="rs-cats hm-cats">
        {categories.map((category) => (
          <button
            key={category.slug}
            type="button"
            className="catb"
            aria-pressed={filter === category.slug}
            aria-controls="vitrine"
            onClick={() => pickCategory(category.slug)}
          >
            <span className="islot hm-s-cat">
              <span className="in">
                {category.icon ? <img src={category.icon} alt="" loading="lazy" /> : null}
              </span>
            </span>
            <strong>{category.name}</strong>
          </button>
        ))}
      </div>
    </div>
  )
}
