'use server'

// What the buttons of "Pessoas" call. Who may, and what else changes with it, is decided in ./people.ts.
import 'server-only'

import { refresh } from 'next/cache'
import { z } from 'zod'
import type { Role } from '../domain/account'
import { personRefusalText } from '../domain/people'
import { changeRole, setDeactivated, type PersonChange } from './people'
import { answerAccessError, getCurrentUser } from './session'

/** What it was and what it is ("Desfazer" sends `before`), or the sentence to show. */
export type PersonAnswer<Value> = { before: Value; after: Value } | { error: string }

const personId = z.string().min(1).max(100)

async function answer<Value>(change: Promise<PersonChange<Value>>): Promise<PersonAnswer<Value>> {
  const result = await change.catch((error: unknown) => answerAccessError(error, '/painel'))
  if ('refusal' in result) return { error: personRefusalText[result.refusal] }
  refresh()
  return result
}

/** The choice "Comprador", "Vendedora" or "Dona". */
export async function updateRole(id: string, role: Role): Promise<PersonAnswer<Role>> {
  const [person, wanted] = [personId.parse(id), z.enum(['buyer', 'seller', 'owner']).parse(role)]
  return answer(changeRole(await getCurrentUser(), person, wanted))
}

/** "Desativar a conta" and "Reativar". */
export async function updateDeactivated(
  id: string,
  deactivated: boolean,
): Promise<PersonAnswer<boolean>> {
  const [person, wanted] = [personId.parse(id), z.boolean().parse(deactivated)]
  return answer(setDeactivated(await getCurrentUser(), person, wanted))
}
