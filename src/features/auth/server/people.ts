import 'server-only'

// "Pessoas" of the panel, for the owner only: who has an account, who sells, who is an owner, and whose
// account is deactivated. Nobody is deleted: the orders and the chats stay.
import { and, asc, desc, eq, inArray, notLike, or, sql, type SQLWrapper } from 'drizzle-orm'
import { db, type Transaction } from '@/db/client'
import { accounts, sellers, sessions, users } from '@/db/schema'
import { AccessError, rolesThat } from '../domain/access'
import { accountSummary, type Role, type User } from '../domain/account'
import type { PeopleAddress, PersonLine, PersonRefusal } from '../domain/people'
import { NO_EMAIL_DOMAIN } from '../domain/profile'
import { oneLine } from '@/lib/form-fields'
import { requireRole } from './session'

export const PEOPLE_PER_PAGE = 50

/** What it was and what it is, to say it and to undo it; or why nothing changed. */
export type PersonChange<Value> = { before: Value; after: Value } | { refusal: PersonRefusal }

/** A text as the search compares it: lower case and without accents. */
const plain = (text: SQLWrapper) =>
  sql`regexp_replace(lower(normalize(${text}, NFD)), '[\\u0300-\\u036f]', '', 'g')`

/**
 * The owners, the sellers, and then the buyers, the newest first; with the search, who has it in the name or
 * e-mail. The first `pages` pages, so a list that grew never repeats or misses who came in meanwhile.
 */
export async function getPeople(
  user: User | null,
  { search = '', pages = 1 }: Partial<PeopleAddress> = {},
): Promise<{ people: PersonLine[]; total: number }> {
  const owner = requireRole(user, rolesThat.manageStore)
  const wanted = oneLine(search.replaceAll('\u0000', '')).slice(0, 100)
  // strpos, not LIKE: "%" and "_" are just characters of the search.
  const where = wanted
    ? or(
        sql`strpos(${plain(users.name)}, ${plain(sql`${wanted}::text`)}) > 0`,
        and(
          notLike(users.email, `%${NO_EMAIL_DOMAIN}`),
          sql`strpos(lower(${users.email}), lower(${wanted}::text)) > 0`,
        ),
      )
    : undefined
  const [rows, total] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        deactivatedAt: users.deactivatedAt,
      })
      .from(users)
      .where(where)
      .orderBy(
        desc(users.role),
        sql`CASE WHEN ${users.role} = 'buyer' THEN NULL ELSE ${users.name} END`,
        desc(users.createdAt),
        asc(users.id),
      )
      .limit(pages * PEOPLE_PER_PAGE),
    db.$count(users, where),
  ])
  const linked = await db
    .select({ userId: accounts.userId, provider: accounts.providerId })
    .from(accounts)
    .where(
      inArray(
        accounts.userId,
        rows.map((row) => row.id),
      ),
    )
  const people = rows.map(({ deactivatedAt, ...row }) => ({
    ...row,
    email: row.email.endsWith(NO_EMAIL_DOMAIN) ? null : row.email,
    source: accountSummary(
      row.name,
      linked.filter((account) => account.userId === row.id).map((account) => account.provider),
    ).source,
    deactivated: deactivatedAt !== null,
    isYou: row.id === owner.id,
  }))
  return { people, total }
}

type Account = Pick<typeof users.$inferSelect, 'id' | 'name' | 'role' | 'deactivatedAt'>

/**
 * Runs `change` on an account, with its row and the ones of the owners locked in the same order by everyone:
 * two owners who take each other out wait here, and the second one is no longer an owner.
 */
async function changeAccount<Value>(
  user: User | null,
  id: string,
  change: (tx: Transaction, account: Account) => Promise<{ before: Value; after: Value }>,
): Promise<PersonChange<Value>> {
  const owner = requireRole(user, rolesThat.manageStore)
  if (id === owner.id) return { refusal: 'self' }
  return db.transaction(async (tx) => {
    const locked = await tx
      .select({
        id: users.id,
        name: users.name,
        role: users.role,
        deactivatedAt: users.deactivatedAt,
      })
      .from(users)
      .where(or(inArray(users.id, [owner.id, id]), eq(users.role, 'owner')))
      .orderBy(asc(users.id))
      .for('no key update')
    const asking = locked.find((account) => account.id === owner.id)
    const account = locked.find((other) => other.id === id)
    if (asking?.role !== 'owner' || asking.deactivatedAt || !account) throw new AccessError(403)
    return change(tx, account)
  })
}

/**
 * The seller profile follows the account: a seller has an active one, who went back to buyer or was
 * deactivated has it stopped (it adds no item), and an owner keeps the one from when they sold. The items
 * stay in the shop, with the owner.
 */
async function updateSeller(tx: Transaction, { id, name, role, deactivatedAt }: Account) {
  const active = role !== 'buyer' && deactivatedAt === null
  if (role === 'seller') {
    await tx
      .insert(sellers)
      .values({ name, userId: id, active })
      .onConflictDoUpdate({ target: sellers.userId, set: { active, updatedAt: new Date() } })
  } else {
    await tx.update(sellers).set({ active }).where(eq(sellers.userId, id))
  }
}

/** Gives or takes a role. It counts from the person's next request on. */
export function changeRole(user: User | null, id: string, role: Role): Promise<PersonChange<Role>> {
  return changeAccount<Role>(user, id, async (tx, account) => {
    await tx.update(users).set({ role }).where(eq(users.id, id))
    await updateSeller(tx, { ...account, role })
    return { before: account.role, after: role }
  })
}

/**
 * Deactivates an account, which ends its sessions and refuses its logins (./auth.ts), or reactivates it as it
 * was. Its orders go on.
 */
export function setDeactivated(
  user: User | null,
  id: string,
  deactivated: boolean,
): Promise<PersonChange<boolean>> {
  return changeAccount<boolean>(user, id, async (tx, account) => {
    const before = account.deactivatedAt !== null
    if (before !== deactivated) {
      const deactivatedAt = deactivated ? new Date() : null
      await tx.update(users).set({ deactivatedAt }).where(eq(users.id, id))
      await updateSeller(tx, { ...account, deactivatedAt })
    }
    // On the way back too: a login that met the deactivation may have left a session after it.
    if (deactivated || before) await tx.delete(sessions).where(eq(sessions.userId, id))
    return { before, after: deactivated }
  })
}
