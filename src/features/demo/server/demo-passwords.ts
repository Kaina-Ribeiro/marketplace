import 'server-only'

// The password login of the seed accounts (the demo login of `/entrar`, only with DEMO_MODE=1).
import { hashPassword } from 'better-auth/crypto'
import { and, eq, inArray } from 'drizzle-orm'
import type { db } from '@/db/client'
import { accounts } from '@/db/schema'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * Gives the demo users `password` (its hash, one salt each), replacing the one they had. With null
 * they have no password login at all.
 */
export async function saveDemoPasswords(
  tx: Transaction,
  userIds: string[],
  password: string | null,
): Promise<void> {
  await tx
    .delete(accounts)
    .where(and(eq(accounts.providerId, 'credential'), inArray(accounts.userId, userIds)))
  if (password === null) return
  const rows = await Promise.all(
    userIds.map(async (userId) => ({
      providerId: 'credential',
      accountId: userId,
      userId,
      password: await hashPassword(password),
    })),
  )
  await tx.insert(accounts).values(rows)
}
