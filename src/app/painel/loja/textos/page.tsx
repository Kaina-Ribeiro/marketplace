// "Textos" (the panel prototype, #textos-dona): the three legal pages.
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { TextsEditor } from '@/features/legal/components/panel/TextsEditor'
import type { LegalPageName } from '@/features/legal/domain/legal-pages'
import { getStoreSettings } from '@/features/settings/server/edit-settings'

export const generateMetadata = () => titleFor(rolesThat.manageStore, 'Textos')

/** The editor, with the page as the buyer reads it. */
export default async function TextsPage() {
  const settings = await getStoreSettings(await getCurrentUser()).catch((error) =>
    answerAccessError(error, '/painel/loja/textos'),
  )
  const published = (page: LegalPageName) => ({
    text: settings?.[`${page}Text`] ?? '',
    version: settings?.[`${page}Version`] ?? null,
    updatedAt: settings?.[`${page}UpdatedAt`] ?? null,
  })
  return (
    <>
      <h1 className="pn-h1">Textos</h1>
      <TextsEditor
        opened={{
          terms: published('terms'),
          refund: published('refund'),
          privacy: published('privacy'),
        }}
      />
    </>
  )
}
