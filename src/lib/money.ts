// Money helpers. Prices live in the database as whole cents (integers) so that no rounding error
// ever reaches a total; this module turns them into the text the buyer reads.

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/**
 * Formats a price in cents as Brazilian reais, e.g. `1800` → `"R$ 18,00"` (with a non-breaking
 * space, so the price never wraps).
 *
 * Throws a `RangeError` for anything that is not a whole, non-negative, safe number of cents:
 * printing a wrong price is worse than failing loudly.
 */
export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError(`formatBRL expects whole, non-negative cents; got ${cents}`)
  }
  return brl.format(cents / 100)
}

/** A price split the way the big prices show it: "R$" small, "18" big, ",00" raised and small. */
export type BRLParts = { currency: string; whole: string; cents: string }

/**
 * Splits `formatBRL(cents)` into its three printed parts, e.g. `1800` →
 * `{ currency: 'R$', whole: '18', cents: ',00' }`. Built on formatBRL, so both always agree and
 * reject the same values.
 */
export function brlParts(cents: number): BRLParts {
  const text = formatBRL(cents)
  const match = /^(\D+?)\s*([\d.]+)(,\d{2})$/u.exec(text)
  if (!match) throw new RangeError(`Unexpected price format: ${text}`)
  return { currency: match[1]!.trim(), whole: match[2]!, cents: match[3]! }
}

/**
 * The cents of a price as a person types it: "6", "6,5", "R$ 6,00", "1.234,56"; also "6.00", for a phone
 * keyboard that only has the dot. Null for anything else, so a typing mistake never becomes a price.
 */
export function parseBRL(typed: string): number | null {
  const text = typed.replace(/^\s*R\$/, '').trim()
  const match =
    /^(\d{1,3}(?:\.\d{3})+|\d{1,12})(?:,(\d{1,2}))?$/.exec(text) ??
    /^(\d{1,12})\.(\d{1,2})$/.exec(text)
  if (!match) return null
  const cents =
    Number(match[1]!.replaceAll('.', '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : null
}

/** A price as its field shows it, "1.234,56": formatBRL without the "R$" that the field draws beside it. */
export function brlInput(cents: number): string {
  const { whole, cents: rest } = brlParts(cents)
  return whole + rest
}
