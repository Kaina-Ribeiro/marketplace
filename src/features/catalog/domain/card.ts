// What an item card shows, derived from the item's stored data (pure: no database, no Next.js).
// The rules reproduce the showcase of Main.dc.html from the demo items; where the artboard is not
// consistent with itself, the choice is written next to the rule and listed in the PR of task 1.5.

/** Item quality, as in `items.quality`. */
export type Quality = 'common' | 'rare' | 'excellent' | 'epic'

/** What a kit piece is inside its kit, as in `kit_pieces.role`. */
export type PieceRole = 'outfit' | 'hat' | 'weapon'

/** One attribute line, as in `items.attributes`. */
export type Attribute = { label: string; value: string }

/** The stored facts a card derives its tag and tooltip from. */
export type CardFacts = {
  kind: 'item' | 'kit'
  level: number | null
  saleUnit: string | null
  attributes: Attribute[]
  /** A kit's pieces in display order; empty for an item. */
  pieceRoles: PieceRole[]
}

/** A name whose last number never stands alone on a line: "Pedra de fortalecimento nível 5". */
export function unbrokenName(name: string): string {
  return name.replace(/ (?=\d+$)/, ' ')
}

const QUALITY_LABEL: Record<Quality, string> = {
  common: 'Comum',
  rare: 'Raro',
  excellent: 'Excelente',
  epic: 'Épico',
}

/** The quality's name on screen: "Comum", "Raro", "Excelente", "Épico". */
export function qualityLabel(quality: Quality): string {
  return QUALITY_LABEL[quality]
}

const QUALITY_CLASS: Record<Quality, string> = {
  common: 'q-co',
  rare: 'q-ra',
  excellent: 'q-ex',
  epic: 'q-ep',
}

/** The CSS class that colours a card by quality (`q-co`, `q-ra`, `q-ex`, `q-ep`, showcase.css). */
export function qualityClass(quality: Quality): string {
  return QUALITY_CLASS[quality]
}

const ROLE_LABEL: Record<PieceRole, string> = { outfit: 'Roupa', hat: 'Chapéu', weapon: 'Arma' }

/** A kit piece's name inside the kit: "Roupa", "Chapéu", "Arma". */
export function pieceRoleLabel(role: PieceRole): string {
  return ROLE_LABEL[role]
}

/** "Roupa, Chapéu e Arma": Portuguese list of the given words. */
export function joinPt(words: string[]): string {
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} e ${words.at(-1)}`
}

const attribute = (facts: CardFacts, label: string) =>
  facts.attributes.find((entry) => entry.label === label)?.value ?? null

/**
 * The small tag in the card's top-right corner, or null for none. First match wins: a kit's
 * piece count ("3 peças"); a pet's stars ("★★★"); "Por unidade" for items sold one by one; the
 * pack size ("×1.000" for "pacote com 1.000"); the level ("Nv. 3"); a duration ("7 dias").
 * The artboard is not consistent for items with both a level and "unidade": the composition
 * stones show "Por unidade" and the "Pérola de Força nível 4" shows "Nv. 4"; this rule follows
 * the majority, so that pearl shows "Por unidade" [proposal, listed in the PR].
 */
export function cardTag(facts: CardFacts): string | null {
  // With fewer than two it is still being put together, in the panel.
  if (facts.kind === 'kit') {
    return facts.pieceRoles.length > 1 ? `${facts.pieceRoles.length} peças` : null
  }
  const stars = Number(attribute(facts, 'Estrelas'))
  if (Number.isInteger(stars) && stars > 0 && stars <= 5) return '★'.repeat(stars)
  if (facts.saleUnit === 'unidade') return 'Por unidade'
  const pack = facts.saleUnit?.match(/^pacote com (.+)$/)
  if (pack) return `×${pack[1]}`
  if (facts.level !== null) return `Nv. ${facts.level}`
  const duration = attribute(facts, 'Duração')
  if (duration) return duration.split(',')[0]!.trim()
  return null
}

/**
 * The attribute lines of the card's tooltip (after "Qualidade: …"): the type first, then the
 * level, then the other attributes in order, then "Venda: por unidade" for items sold one by one;
 * a kit lists its pieces ("Peças: Roupa, Chapéu e Arma") instead of its stored attributes.
 */
export function tooltipLines(facts: CardFacts): Attribute[] {
  const type = facts.attributes.filter((entry) => entry.label === 'Tipo')
  if (facts.kind === 'kit') {
    return [...type, { label: 'Peças', value: joinPt(facts.pieceRoles.map(pieceRoleLabel)) }]
  }
  const lines = [...type]
  if (facts.level !== null) lines.push({ label: 'Nível', value: String(facts.level) })
  lines.push(...facts.attributes.filter((entry) => entry.label !== 'Tipo'))
  if (facts.saleUnit === 'unidade') lines.push({ label: 'Venda', value: 'por unidade' })
  return lines
}

/**
 * Up to this many units the card says how many are left ("Restam 3", in orange); above it, just
 * "Em estoque" (green). The artboards never say where the line is [proposal, listed in the PR].
 */
export const LOW_STOCK_MAX = 5

/** The stock line of a card ("Em estoque", "Restam 3", "Resta 1"), or null when sold out. */
export function stockLine(units: number): { text: string; low: boolean } | null {
  if (units <= 0) return null
  if (units > LOW_STOCK_MAX) return { text: 'Em estoque', low: false }
  return { text: units === 1 ? 'Resta 1' : `Restam ${units}`, low: true }
}

/**
 * The line under a big price: "por pacote, à vista no Pix" for "pacote com 1.000" (the first word
 * of the sale unit), or "à vista no Pix" when the item has no sale unit.
 */
export function priceNote(saleUnit: string | null): string {
  const unit = perUnit(saleUnit)
  return unit ? `${unit}, à vista no Pix` : 'à vista no Pix'
}

/** "por pacote" for "pacote com 1.000"; null when the item has no sale unit. */
export function perUnit(saleUnit: string | null): string | null {
  const unit = saleUnit?.trim().split(/\s+/)[0]
  return unit ? `por ${unit}` : null
}

/** "24 itens à venda", "1 item à venda". */
export function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'itens'} à venda`
}
