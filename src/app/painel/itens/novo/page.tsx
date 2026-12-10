// "Novo item" of the panel.
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { ItemForm } from '@/features/catalog/components/panel/ItemForm'
import { getItemFormOptions, getShelf } from '@/features/catalog/server/panel-items'

export const generateMetadata = () => titleFor(rolesThat.usePanel, 'Novo item')

/** The empty form. */
export default async function NewItemPage() {
  const user = await getCurrentUser()
  const [options, shelf] = await Promise.all([
    getItemFormOptions(user),
    getShelf(user, null),
  ]).catch((error) => answerAccessError(error, '/painel/itens/novo'))
  return <ItemForm item={null} options={options} shelf={shelf} />
}
