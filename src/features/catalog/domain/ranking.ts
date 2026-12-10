// What the buttons of "Mais vendidos" do to the list (pure). It is saved whole, as item ids in their order.
import { MAX_RANKING } from './panel-items'

/** The item one place up (-1) or down (1). The same list when there is no such place. */
export function movedInRanking(ids: readonly number[], id: number, by: -1 | 1): readonly number[] {
  const at = ids.indexOf(id)
  const other = ids[at + by]
  if (at < 0 || other === undefined) return ids
  return ids.map((one) => (one === id ? other : one === other ? id : one))
}

/**
 * "Desfazer" of an item taken out of `before`: it has its place again. When somebody else has the last one, the
 * list is the one of before.
 */
export function putBackInRanking(
  ids: readonly number[],
  before: readonly number[],
  id: number,
): readonly number[] {
  if (ids.includes(id)) return ids
  if (ids.length >= MAX_RANKING) return before
  return ids.toSpliced(before.indexOf(id), 0, id)
}
