import 'server-only'

// "Dados da loja" of the panel, for the owner only. The legal texts of the same row are written by
// features/legal/server/publish-text.ts.
import { db } from '@/db/client'
import { settings } from '@/db/schema'
import { rolesThat } from '@/features/auth/domain/access'
import type { User } from '@/features/auth/domain/account'
import { requireRole } from '@/features/auth/server/session'
import { checkStoreForm, type StoreForm, type StoreFormErrors } from '../domain/store-form'
import { getSettings, type Settings } from './queries'
import { afterStoreWrite } from '@/lib/store-cache'

/** The settings for the owner's screens; null before the first save. */
export async function getStoreSettings(user: User | null): Promise<Settings | null> {
  requireRole(user, rolesThat.manageStore)
  return getSettings()
}

/**
 * Stores the form, whole: of two owners at the same time, the last one wins. An order already made keeps
 * its price and its Pix time; the delivery time and the automatic confirmation also count for it.
 */
export async function saveStore(
  user: User | null,
  form: StoreForm,
): Promise<{ saved: true } | { errors: StoreFormErrors }> {
  requireRole(user, rolesThat.manageStore)
  const checked = checkStoreForm(form)
  if ('errors' in checked) return checked
  await afterStoreWrite(
    db
      .insert(settings)
      .values({ id: 1, ...checked.values })
      .onConflictDoUpdate({
        target: settings.id,
        set: { ...checked.values, updatedAt: new Date() },
      }),
  )
  return { saved: true }
}
