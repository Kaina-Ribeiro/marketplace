import 'server-only'

// The game server the shop is selling on. In v1 there is one, "Orbelia Clássico", and
// no switch screen: the current one is the first active game server. This file is the only place
// that changes when the switch screen arrives (it will read the visitor's choice).
import { asc, eq } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '@/db/client'
import { gameServers } from '@/db/schema'

/** A game server as the pages need it. */
export type GameServer = { id: number; name: string; slug: string }

/** The first active game server by sort order, or null when none is active. */
export async function findCurrentGameServer(): Promise<GameServer | null> {
  const [row] = await db
    .select({ id: gameServers.id, name: gameServers.name, slug: gameServers.slug })
    .from(gameServers)
    .where(eq(gameServers.active, true))
    .orderBy(asc(gameServers.sortOrder), asc(gameServers.id))
    .limit(1)
  return row ?? null
}

/**
 * The game server every item query is scoped to. Memoized per request. Returns null on a
 * database without an active game server (a fresh database before `pnpm seed`): pages then show
 * no items rather than failing.
 */
export const getCurrentGameServer = cache(findCurrentGameServer)
