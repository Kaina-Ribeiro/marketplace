import 'server-only'

// "Mais vendidos" of the panel, for the owner only: the items chosen for the places of the home that have no
// sales yet, in their order.
import { and, asc, eq, inArray, isNotNull, or } from 'drizzle-orm'
import { db } from '@/db/client'
import { gameServers, items } from '@/db/schema'
import { AccessError, rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { MAX_RANKING } from '../domain/panel-items'
import type { Change } from './edit-items'
import { storeChanged } from '@/lib/store-cache'

/**
 * Puts these items, in this order, in the places of the home: one call to add, remove or move, and the
 * `before` of its answer undoes it. Of two owners at the same time, the list of the last one stays, whole.
 */
export async function saveRanking(
  user: User | null,
  itemIds: readonly number[],
): Promise<Change<number[]>> {
  requireRole(user, rolesThat.manageStore)
  if (itemIds.length > MAX_RANKING || new Set(itemIds).size < itemIds.length) {
    throw new RangeError(`The ranking takes up to ${MAX_RANKING} different items.`)
  }
  const gameServer = await getCurrentGameServer()
  if (!gameServer) throw new AccessError(403)
  const result = await db.transaction(async (tx) => {
    // One list at a time. The items alone would not do: two lists may have no item in common.
    await tx
      .select({ id: gameServers.id })
      .from(gameServers)
      .where(eq(gameServers.id, gameServer.id))
      .for('no key update')
    const rows = await tx
      .select({ id: items.id, position: items.rankingPosition })
      .from(items)
      .where(
        and(
          eq(items.gameServerId, gameServer.id),
          or(isNotNull(items.rankingPosition), inArray(items.id, [...itemIds])),
        ),
      )
      .orderBy(asc(items.id))
      .for('no key update')
    const found = new Map(rows.map((row) => [row.id, row.position]))
    if (itemIds.some((id) => !found.has(id))) throw new AccessError(403)
    for (const { id, position } of rows) {
      const index = itemIds.indexOf(id)
      const rankingPosition = index < 0 ? null : index + 1
      if (rankingPosition !== position) {
        await tx.update(items).set({ rankingPosition }).where(eq(items.id, id))
      }
    }
    const before = rows
      .filter((row) => row.position !== null)
      .sort((a, b) => a.position! - b.position! || a.id - b.id)
      .map((row) => row.id)
    return { before, after: [...itemIds] }
  })
  storeChanged()
  return result
}
