// Words and addresses of the item and kit pages (pure), taken from Item.dc.html and Kit.dc.html.
import { formatBRL } from '@/lib/money'
import { qualityLabel, tooltipLines, type Attribute, type CardFacts, type Quality } from './card'

/** The page of an item or kit. */
export function itemHref(item: {
  kind: 'item' | 'kit'
  slug: string
}): `/item/${string}` | `/kit/${string}` {
  return item.kind === 'kit' ? `/kit/${item.slug}` : `/item/${item.slug}`
}

/** The item or kit whose page or checkout `path` is, or null for any other page. */
export function itemOfPath(path: string): { kind: 'item' | 'kit' | 'any'; slug: string } | null {
  const match = /^\/(item|kit|comprar)\/([^/?#]+)(?:[?#]|$)/.exec(path)
  if (!match) return null
  const kind = match[1] as 'item' | 'kit' | 'comprar'
  return { kind: kind === 'comprar' ? 'any' : kind, slug: match[2]! }
}

/** "1 unidade", "1 pacote com 1.000", "1 kit": what one unit is, in the order summary. */
export function oneUnitLabel(item: { kind: 'item' | 'kit'; saleUnit: string | null }): string {
  return `1 ${item.saleUnit ?? (item.kind === 'kit' ? 'kit' : 'unidade')}`
}

/**
 * The "Atributos" list of an item (or of a kit's piece): the quality, then the lines of the card's
 * window. Not "Venda": the buy box says it next to the price.
 */
export function attributeRows(
  item: Pick<CardFacts, 'level' | 'attributes'> & { quality: Quality },
): Attribute[] {
  const { level, attributes } = item
  return [
    { label: 'Qualidade', value: qualityLabel(item.quality) },
    ...tooltipLines({ kind: 'item', saleUnit: null, level, attributes, pieceRoles: [] }),
  ]
}

/** "Excelente · Nv. 4", or just "Épico" for an item without a level. */
export function qualityLine(quality: Quality, level: number | null): string {
  return level === null ? qualityLabel(quality) : `${qualityLabel(quality)} · Nv. ${level}`
}

/** The word under the number of units left. */
export function availableLabel(units: number): string {
  return units === 1 ? 'disponível' : 'disponíveis'
}

/** "Mais pérolas à venda"; without a category, "Mais itens à venda". */
export function moreItemsTitle(categoryName: string | null): string {
  return `Mais ${categoryName?.toLocaleLowerCase('pt-BR') ?? 'itens'} à venda`
}

/** The page's description for search results and shared links, from the item's own data. */
export function itemSummary(item: {
  name: string
  priceCents: number
  quality: Quality
  sellerName: string
}): string {
  return (
    `${item.name} por ${formatBRL(item.priceCents)} no Pix. ` +
    `Qualidade: ${qualityLabel(item.quality)}. ` +
    `Vendido por ${item.sellerName}. Chega no correio do jogo.`
  )
}
