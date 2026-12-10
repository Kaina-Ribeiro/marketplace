// The catalog (task 1.6): Catalogo.dc.html from 600 px, CatalogoCelular.dc.html below. The filters
// live in the address (features/catalog/domain/filters.ts); a value that does not exist is ignored.
import type { Metadata } from 'next'
import { CatalogView } from '@/features/catalog/components/CatalogView'
import { countLabel } from '@/features/catalog/domain/card'
import { parseFilters } from '@/features/catalog/domain/filters'
import { getCatalog } from '@/features/catalog/server/catalog'
import { getHomeCategories } from '@/features/catalog/server/home'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'

/** The game server's categories, the filters of the address and the list they give. */
async function read(searchParams: PageProps<'/itens'>['searchParams']) {
  const [params, gameServer] = await Promise.all([searchParams, getCurrentGameServer()])
  // A database without an active game server (before `pnpm seed`) shows the empty state.
  const categories = gameServer ? await getHomeCategories(gameServer.id) : []
  const filters = parseFilters(
    params,
    categories.map((category) => category.slug),
  )
  return { gameServer, categories, filters }
}

/** The title names the category on screen; the description counts what is on sale in it. */
export async function generateMetadata({ searchParams }: PageProps<'/itens'>): Promise<Metadata> {
  const { gameServer, categories, filters } = await read(searchParams)
  const category = categories.find((entry) => entry.slug === filters.category)
  const cards = gameServer ? await getCatalog(gameServer.id, filters) : []
  const names = category ? category.name : categories.map((entry) => entry.name).join(', ')
  return {
    title: category?.name ?? 'Todos os itens',
    description: `${countLabel(cards.length)}${names ? `: ${names}` : ''}. Chega no correio do jogo.`,
    // Each filter is the same list cut another way: the address without filters is the one to index.
    alternates: { canonical: '/itens' },
  }
}

/** The catalog page. */
export default async function CatalogRoute({ searchParams }: PageProps<'/itens'>) {
  const { gameServer, categories, filters } = await read(searchParams)
  const cards = gameServer ? await getCatalog(gameServer.id, filters) : []
  return <CatalogView filters={filters} categories={categories} cards={cards} />
}
