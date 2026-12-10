// Whole numbers as the site writes them.

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

/** "21", "12.345". */
export function formatNumber(value: number): string {
  return integer.format(value)
}
