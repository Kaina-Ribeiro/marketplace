// The numbers that come from buyers: ratings (features/reviews/server/queries.ts) and weekly sales with the
// up/down marker (../server/numbers.ts). Types and the words of Main.dc.html and Item.dc.html (pure: no
// database, no Next.js).
import { formatNumber } from '@/lib/number'

/** The average of an item's reviews, from 1 to 5, and how many there are. */
export type Rating = { average: number; count: number }

/** Where a ranked item went since last week. */
export type Movement = { kind: 'up' | 'down'; places: number } | { kind: 'same' } | { kind: 'new' }

/** The last 7 days of a ranked item; the first place has no marker (`movement: null`). */
export type WeekNumbers = { sales: number; movement: Movement | null }

/** "4,9", "5,0". */
export function ratingAverage(average: number): string {
  return average.toFixed(1).replace('.', ',')
}

/** "21 avaliações", "1 avaliação". */
export function reviewsLabel(count: number): string {
  return count === 1 ? '1 avaliação' : `${formatNumber(count)} avaliações`
}

/** "41 vendidos na semana", under the first place. */
export function soldLabel(sales: number): string {
  return sales === 1 ? '1 vendido na semana' : `${formatNumber(sales)} vendidos na semana`
}

/** The word after the number of a ranking row: "23 vendas". */
export function salesLabel(sales: number): string {
  return sales === 1 ? 'venda' : 'vendas'
}

/** The marker under a position: its class (item.css), what it shows and what it means. */
export function movementMark(movement: Movement): {
  className: 'up' | 'dn' | 'eq' | 'nw'
  text: string
  label: string
} {
  switch (movement.kind) {
    case 'up':
      return { className: 'up', text: `▲ ${movement.places}`, label: `Subiu ${movement.places}` }
    case 'down':
      return { className: 'dn', text: `▼ ${movement.places}`, label: `Caiu ${movement.places}` }
    case 'same':
      return { className: 'eq', text: '=', label: 'Manteve a posição' }
    case 'new':
      return { className: 'nw', text: 'Novo', label: 'Entrou no ranking' }
  }
}
