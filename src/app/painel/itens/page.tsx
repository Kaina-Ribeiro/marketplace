// "Itens" of the panel: the bag with what the seller sells, or what everybody sells for the owner.
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { ItemsPanel } from '@/features/catalog/components/panel/ItemsPanel'
import { getPanelItems } from '@/features/catalog/server/panel-items'
import { KeepFresh } from '@/lib/ui/panel/KeepFresh'

export const generateMetadata = () => titleFor(rolesThat.usePanel, 'Itens')

/** The bag; a sale changes it, so it is read again every minute. */
export default async function PanelItemsPage() {
  const items = await getPanelItems(await getCurrentUser()).catch((error) =>
    answerAccessError(error, '/painel/itens'),
  )
  return (
    <>
      <ItemsPanel items={items} />
      <KeepFresh now={new Date().toISOString()} />
    </>
  )
}
