// The home's showcase rules (pure), as the script of Main.dc.html behaves: clicking a category
// filters the showcase and clicking it again shows everything; 12 cards show until "Ver todos os
// N itens"; the count reads "N itens à venda". Also the kit's "Você economiza" count-up.
import { formatBRL } from '@/lib/money'

/** The filter value that shows every category. */
export const ALL = 'all'

/** Cards shown before "Ver todos os N itens" (Main.dc.html shows 12 of 24). */
export const SHOWCASE_PREVIEW = 12

/** The filter after clicking category `clicked`: that category, or everything if it was on. */
export function nextFilter(current: string, clicked: string): string {
  return clicked === current ? ALL : clicked
}

/** What the showcase shows for a filter: each card with whether it shows, and the button. */
export function showcaseView<T extends { category: { slug: string } }>(
  cards: readonly T[],
  filter: string,
  showAll: boolean,
) {
  const items = cards.map((card, index) => {
    const matches = filter === ALL || card.category.slug === filter
    // The preview limit only applies to "everything"; a category shows all of its cards.
    const shown = matches && (filter !== ALL || showAll || index < SHOWCASE_PREVIEW)
    return { card, shown }
  })
  const matching = filter === ALL ? cards.length : items.filter((entry) => entry.shown).length
  return {
    items,
    matching,
    moreButton: filter === ALL && !showAll && cards.length > SHOWCASE_PREVIEW,
  }
}

/**
 * The "Você economiza" amount at `progress` (0 to 1) of its count-up: the whole difference eased
 * out with a cubic curve, as the artboard animates it over 1.4 s.
 */
export function savingsAt(savingCents: number, progress: number): string {
  const p = Math.min(1, Math.max(0, progress))
  const eased = 1 - Math.pow(1 - p, 3)
  return formatBRL(Math.round(savingCents * eased))
}
