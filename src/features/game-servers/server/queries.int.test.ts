// Integration tests for getCurrentGameServer(): in v1 it is the one active game server
//, and a database without one is a setup error, never an empty shop.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { gameServers } from '@/db/schema'
import { createGameServer, resetCatalog } from '@/test/catalog'
import { findCurrentGameServer } from './queries'

beforeEach(async () => {
  await resetCatalog()
})

describe('findCurrentGameServer', () => {
  it('returns the active game server', async () => {
    const off = await createGameServer('old')
    await db.update(gameServers).set({ active: false }).where(eq(gameServers.id, off.id))
    const on = await createGameServer('Orbelia Clássico')
    expect(await findCurrentGameServer()).toMatchObject({ id: on.id, name: 'Orbelia Clássico' })
  })

  it('picks the first by sort order when more than one is active', async () => {
    const second = await createGameServer('second')
    const first = await createGameServer('first')
    await db.update(gameServers).set({ sortOrder: 2 }).where(eq(gameServers.id, second.id))
    await db.update(gameServers).set({ sortOrder: 1 }).where(eq(gameServers.id, first.id))
    expect((await findCurrentGameServer())?.id).toBe(first.id)
  })

  it('returns null when no game server is active', async () => {
    expect(await findCurrentGameServer()).toBeNull()
  })
})
