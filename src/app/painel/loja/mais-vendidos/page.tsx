// "Mais vendidos" (the panel prototype, #ranking-dona): the owner's list for the places of the home without sales.
import { rolesThat } from '@/features/auth/domain/access'
import {
  answerAccessError,
  getCurrentUser,
  requireRole,
  titleFor,
} from '@/features/auth/server/session'
import { RankingEditor } from '@/features/catalog/components/panel/RankingEditor'
import { rankingOf } from '@/features/catalog/domain/panel-items'
import { getPanelItems } from '@/features/catalog/server/panel-items'

export const generateMetadata = () => titleFor(rolesThat.manageStore, 'Mais vendidos')

/** The list in its order, and who may join it. */
export default async function RankingPage() {
  const user = await getCurrentUser()
  try {
    // The read is also for the seller, with her own items.
    requireRole(user, rolesThat.manageStore)
  } catch (error) {
    answerAccessError(error, '/painel/loja/mais-vendidos')
  }
  const items = await getPanelItems(user)
  return (
    <>
      <h1 className="pn-h1">Mais vendidos</h1>
      <p className="pn-lead">
        Itens com venda na semana sobem sozinhos. Esta lista completa os lugares que sobram na
        página inicial.
      </p>
      <RankingEditor items={items} ranked={rankingOf(items).ranked.map((item) => item.id)} />
    </>
  )
}
