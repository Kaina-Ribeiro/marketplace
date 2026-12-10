// The catalog with its filters (task 1.6), kept between visits (src/lib/store-cache.ts). The buyer's address is
// `/itens?categoria=perolas&qualidade=epico&ordem=menor-preco`; next.config.ts rewrites it to this path
// (src/features/catalog/domain/kept-catalog.ts), so each list is drawn once. A search (`q`) is still the page
// of each visit, src/app/(site)/itens/page.tsx, with the same view.
import type { Metadata } from 'next'
import { CatalogView } from '@/features/catalog/components/CatalogView'
import { countLabel } from '@/features/catalog/domain/card'
import { parseFilters } from '@/features/catalog/domain/filters'
import { paramsOfKeptPath } from '@/features/catalog/domain/kept-catalog'
import { getCatalog } from '@/features/catalog/server/catalog'
import { getHomeCategories } from '@/features/catalog/server/home'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'

type Props = PageProps<'/itens/[categoria]/[qualidade]/[ordem]'>

/**
 * No list at `next build`, which has no database: each is drawn on its first visit and kept from then on. A
 * category that does not exist is ignored, as in the address of each visit.
 */
export function generateStaticParams(): { categoria: string; qualidade: string; ordem: string }[] {
  return []
}

/** The game server's categories, the filters of the path and the list they give. */
async function read(params: Props['params']) {
  const [parts, gameServer] = await Promise.all([params, getCurrentGameServer()])
  // A database without an active game server (before `pnpm seed`) shows the empty state.
  const categories = gameServer ? await getHomeCategories(gameServer.id) : []
  const filters = parseFilters(
    paramsOfKeptPath(parts),
    categories.map((category) => category.slug),
  )
  const cards = gameServer ? await getCatalog(gameServer.id, filters) : []
  return { categories, filters, cards }
}

/** The title names the category on screen; the description counts what is on sale in it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categories, filters, cards } = await read(params)
  const category = categories.find((entry) => entry.slug === filters.category)
  const names = category ? category.name : categories.map((entry) => entry.name).join(', ')
  return {
    title: category?.name ?? 'Todos os itens',
    description: `${countLabel(cards.length)}${names ? `: ${names}` : ''}. Chega no correio do jogo.`,
    // Each filter is the same list cut another way: the address without filters is the one to index.
    alternates: { canonical: '/itens' },
  }
}

/** The catalog page of a kept list. */
export default async function KeptCatalogRoute({ params }: Props) {
  const { categories, filters, cards } = await read(params)
  return <CatalogView filters={filters} categories={categories} cards={cards} />
}
