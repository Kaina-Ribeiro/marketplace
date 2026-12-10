// The panel's item list (pure): the state of each item, and the filter the screen runs while the person
// types. The list is one seller's, some dozens of lines, so the page has all of it.
import { LOW_STOCK_MAX, type Attribute } from './card'
import { searchWords } from './filters'

/** "Escondido" comes first: a hidden item that ran out is hidden. `low` is the shop's "Restam 3". */
export type ItemState = 'onSale' | 'low' | 'soldOut' | 'hidden'

type Stocked = { active: boolean; availableStock: number }
type Listed = Stocked & { name: string; category: string }

export function itemState({ active, availableStock }: Stocked): ItemState {
  if (!active) return 'hidden'
  if (availableStock <= 0) return 'soldOut'
  return availableStock <= LOW_STOCK_MAX ? 'low' : 'onSale'
}

/** How many items each filter shows, whatever is in the search. */
export function countItems(items: readonly Stocked[]): Record<ItemState | 'all', number> {
  const counts = { all: items.length, onSale: 0, low: 0, soldOut: 0, hidden: 0 }
  for (const item of items) counts[itemState(item)] += 1
  return counts
}

/** The items in this state whose name or category has every word of the search, accents aside. */
export function filterItems<Item extends Listed>(
  items: readonly Item[],
  { state, search = '' }: { state?: ItemState; search?: string },
): Item[] {
  const words = searchWords(search)
  return items.filter((item) => {
    if (state && itemState(item) !== state) return false
    const text = searchWords(`${item.name} ${item.category}`).join(' ')
    return words.every((word) => text.includes(word))
  })
}

/** The tabs of the bag: "Todos", "Estoque baixo" (what ran out is there too) and "Escondidos". */
export type BagTab = 'all' | 'low' | 'hidden'

export function inTab(item: Stocked, tab: BagTab): boolean {
  const state = itemState(item)
  if (tab === 'low') return state === 'low' || state === 'soldOut'
  return tab === 'all' || state === 'hidden'
}

/** The number of each tab. */
export function countTabs(items: readonly Stocked[]): Record<BagTab, number> {
  const { all, low, soldOut, hidden } = countItems(items)
  return { all, low: low + soldOut, hidden }
}

/**
 * The ids of the bag: what ran out, what is about to, and at the end the hidden ones. The screen takes it when it
 * opens or the tab changes, so an item never jumps away from the finger that is changing its stock.
 */
export function bagOrder(items: readonly (Stocked & { id: number })[]): number[] {
  const place = (item: Stocked) => (item.active ? item.availableStock : Infinity)
  return [...items]
    .sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b)))
    .map((item) => item.id)
}

/** The lines of the parchment's list, at most. */
const MAX_FACTS = 5

/** What the buyer reads about an item, as its parchment says it: how it is sold, then its attributes. */
export function saleFacts(item: { saleUnit: string | null; attributes: Attribute[] }): Attribute[] {
  const sold =
    item.saleUnit && item.saleUnit !== 'unidade'
      ? [{ label: 'Vendido por', value: item.saleUnit }]
      : []
  return [...sold, ...item.attributes].slice(0, MAX_FACTS)
}

/** What is left of a kit's piece: "resta 1", "restam 3", "esgotado". */
export function pieceLeft(stock: number): string {
  if (stock <= 0) return 'esgotado'
  return stock === 1 ? 'resta 1' : `restam ${stock.toLocaleString('pt-BR')}`
}

// "…, 3 estrelas", "… nível 5", "… (feminino)", "… com 1.000", "… 12".
const NAME_END =
  /^(.+?)(,\s+[^\s,]+(?:\s+[^\s,]+)?|\s+nível \S+.*|\s+\([^)]+\).*|\s+com \S+|\s+\d[\d.]*)$/i

/**
 * A name cut where its end begins, or null when the end tells nothing apart. Two items often differ only there,
 * so when a name does not fit it is its start that is cut: "Pedra de fortaleci… / nível 5".
 */
export function nameEnds(name: string): { start: string; gap: string; end: string } | null {
  const match = NAME_END.exec(name)
  if (!match) return null
  const gap = /^,?\s+/.exec(match[2]!)![0]
  return { start: match[1]!, gap, end: match[2]!.slice(gap.length) }
}

/** How many places the best sellers of the home have. */
export const MAX_RANKING = 8

/** The owner's best sellers in their order, and the items on the shop that may join them. */
export function rankingOf<Item extends { active: boolean; rankingPosition: number | null }>(
  items: readonly Item[],
): { ranked: Item[]; others: Item[] } {
  return {
    ranked: items
      .filter((item) => item.rankingPosition !== null)
      .sort((a, b) => a.rankingPosition! - b.rankingPosition!),
    others: items.filter((item) => item.active && item.rankingPosition === null),
  }
}
