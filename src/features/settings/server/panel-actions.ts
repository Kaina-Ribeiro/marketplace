'use server'

// What the screen "Dados da loja" calls. Who may write is decided in ./edit-settings.ts; every page reads the
// settings at each visit, so after a change only the panel's own page is drawn again.
import 'server-only'

import { refresh } from 'next/cache'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { formAlert } from '@/lib/form-alert'
import { storeFieldNames, type StoreForm, type StoreFormErrors } from '../domain/store-form'
import { saveStore } from './edit-settings'

/** What the form shows after it was sent. */
export type StoreAnswer = { saved: true } | { errors: StoreFormErrors; alert: string }

/**
 * "Salvar dados da loja". Fields: `entrega` (minutes), `abre` and `fecha` (hours), `minimo` (money), `pix`
 * (minutes), `confirma` (days), `whatsapp`, `discord`, `razao`, `cnpj`, `cidade` and `email`.
 */
export async function submitStore(
  _previous: StoreAnswer | null,
  data: FormData,
): Promise<StoreAnswer> {
  const form = Object.fromEntries(
    Object.entries(storeFieldNames).map(([field, name]) => {
      const value = data.get(name)
      return [field, typeof value === 'string' ? value : '']
    }),
  ) as StoreForm
  const result = await saveStore(await getCurrentUser(), form).catch((error: unknown) =>
    answerAccessError(error, '/painel'),
  )
  if ('errors' in result) {
    return { errors: result.errors, alert: formAlert(result.errors, 'salvar') ?? '' }
  }
  refresh()
  return result
}
