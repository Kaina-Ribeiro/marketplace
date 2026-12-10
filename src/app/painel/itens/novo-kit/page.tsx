// "Novo kit" of the panel.
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { KitForm } from '@/features/catalog/components/panel/KitForm'
import {
  getItemFormOptions,
  getPieceOptions,
  getShelf,
} from '@/features/catalog/server/panel-items'

export const generateMetadata = () => titleFor(rolesThat.usePanel, 'Novo kit')

/** The empty form. */
export default async function NewKitPage() {
  const user = await getCurrentUser()
  const [{ sellers }, pieces, shelf] = await Promise.all([
    getItemFormOptions(user),
    getPieceOptions(user),
    getShelf(user, null),
  ]).catch((error) => answerAccessError(error, '/painel/itens/novo-kit'))
  return <KitForm kit={null} options={pieces} sellers={sellers} shelf={shelf} />
}
