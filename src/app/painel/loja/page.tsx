// "Dados da loja" (the panel prototype, #loja-dona).
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { StoreDataForm } from '@/features/settings/components/panel/StoreDataForm'
import { firstStoreForm, storeFormOf } from '@/features/settings/domain/store-form'
import { getStoreSettings } from '@/features/settings/server/edit-settings'

export const generateMetadata = () => titleFor(rolesThat.manageStore, 'Dados da loja')

/** What the store promises, its rules and its contact. */
export default async function StoreDataPage() {
  const settings = await getStoreSettings(await getCurrentUser()).catch((error) =>
    answerAccessError(error, '/painel/loja'),
  )
  return (
    <>
      <h1 className="pn-h1">Dados da loja</h1>
      <StoreDataForm opened={settings ? storeFormOf(settings) : firstStoreForm} />
    </>
  )
}
