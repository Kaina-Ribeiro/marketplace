// The weekly sales drawn in the approved prototype (Main.dc.html), by item slug: the 8 items of the ranking.
// Made-up numbers: only demo mode shows them, through features/catalog/server/numbers.ts, and nothing writes
// them to the database. The ratings are in ./demo-reviews.ts, as reviews.
import type { Movement, WeekNumbers } from '@/features/catalog/domain/numbers'

const week = (sales: number, movement: Movement | null): WeekNumbers => ({ sales, movement })

/** From the 1st to the 8th place. */
export const demoWeeks: Record<string, WeekNumbers> = {
  'cristais-pacote-com-1000': week(41, null),
  'perola-de-forca-nivel-4': week(23, { kind: 'up', places: 1 }),
  'pet-golem-pequeno-3-estrelas': week(19, { kind: 'up', places: 3 }),
  'coroa-de-estrelas-feminino': week(15, { kind: 'down', places: 1 }),
  'super-faca-do-ronin': week(12, { kind: 'new' }),
  'pedra-de-fortalecimento-nivel-5': week(11, { kind: 'down', places: 2 }),
  'bencao-celeste': week(9, { kind: 'same' }),
  'kit-ronin-feminino-completo': week(6, { kind: 'up', places: 2 }),
}
