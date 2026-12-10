// "Editar o item" or "Editar o kit" of the panel. Someone else's item, and one that does not exist, are the same
// 404.
import { notFound } from 'next/navigation'
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { ItemForm } from '@/features/catalog/components/panel/ItemForm'
import { KitForm } from '@/features/catalog/components/panel/KitForm'
import {
  getItemFormOptions,
  getPanelItem,
  getPieceOptions,
  getShelf,
} from '@/features/catalog/server/panel-items'

export const generateMetadata = () => titleFor(rolesThat.usePanel, 'Editar')

/** The form with what the item has now. */
export default async function EditItemPage({ params }: PageProps<'/painel/itens/[id]'>) {
  const { id: typed } = await params
  if (!/^[1-9]\d{0,8}$/.test(typed)) notFound()
  const id = Number(typed)
  const user = await getCurrentUser()
  const item = await getPanelItem(user, id).catch((error) =>
    answerAccessError(error, `/painel/itens/${id}`),
  )
  const [options, shelf] = await Promise.all([getItemFormOptions(user), getShelf(user, id)])
  if (item.kind === 'item') return <ItemForm item={item} options={options} shelf={shelf} />
  const pieces = await getPieceOptions(user, item.sellerId)
  return <KitForm kit={item} options={pieces} sellers={options.sellers} shelf={shelf} />
}
