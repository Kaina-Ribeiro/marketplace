// The catalog's filters (pure): what `/itens?categoria=perolas&qualidade=epico&q=&ordem=menor-preco`
// means, and the address of a set of filters. The address is the only place the filters live, so
// back, forward and a shared link restore the same list. Values in the address are Portuguese
// (the buyer sees them); in the code they are the database's own.
import type { Quality } from './card'

/** The order of the list: "Mais vendidos", "Menor preço", "Maior preço". */
export type CatalogSort = 'popular' | 'price-asc' | 'price-desc'

/** What the catalog lists. `null` or '' means "not filtered by this". */
export type CatalogFilters = {
  category: string | null
  quality: Quality | null
  search: string
  sort: CatalogSort
}

/** Everything on sale, best sellers first: how the page opens. */
export const EMPTY_FILTERS: CatalogFilters = {
  category: null,
  quality: null,
  search: '',
  sort: 'popular',
}

/** Longest search text read from the address; the longest item name has under 50 letters. */
export const MAX_SEARCH_LENGTH = 80

/** The qualities in the order of the filter, with their value in the address. */
export const QUALITY_PARAMS: readonly { quality: Quality; param: string }[] = [
  { quality: 'common', param: 'comum' },
  { quality: 'rare', param: 'raro' },
  { quality: 'excellent', param: 'excelente' },
  { quality: 'epic', param: 'epico' },
]

/** The orders with their value in the address and their words on screen. */
export const SORT_OPTIONS: readonly { sort: CatalogSort; param: string; label: string }[] = [
  { sort: 'popular', param: 'mais-vendidos', label: 'Mais vendidos' },
  { sort: 'price-asc', param: 'menor-preco', label: 'Menor preço' },
  { sort: 'price-desc', param: 'maior-preco', label: 'Maior preço' },
]

/** The page's `searchParams`, as Next.js gives them. */
export type RawParams = Record<string, string | string[] | undefined>

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? ''

/** The search text as it is used: no control characters, single spaces, at most 80 letters. */
export function cleanSearch(text: string): string {
  return text
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim()
    .slice(0, MAX_SEARCH_LENGTH)
    .trim()
}

/** Reads the filters from the address; a value that does not exist counts as not filtered. */
export function parseFilters(params: RawParams, categorySlugs: readonly string[]): CatalogFilters {
  const category = first(params.categoria)
  const quality = first(params.qualidade)
  const sort = first(params.ordem)
  return {
    category: categorySlugs.includes(category) ? category : null,
    quality: QUALITY_PARAMS.find((entry) => entry.param === quality)?.quality ?? null,
    search: cleanSearch(first(params.q)),
    sort: SORT_OPTIONS.find((entry) => entry.param === sort)?.sort ?? 'popular',
  }
}

/** The catalog's address for these filters; the ones left out are not filtered. */
export function catalogHref(filters: Partial<CatalogFilters> = {}): '/itens' | `/itens?${string}` {
  const { category, quality, search, sort } = { ...EMPTY_FILTERS, ...filters }
  const params = new URLSearchParams()
  if (category) params.set('categoria', category)
  if (quality)
    params.set('qualidade', QUALITY_PARAMS.find((entry) => entry.quality === quality)!.param)
  if (search) params.set('q', search)
  if (sort !== 'popular')
    params.set('ordem', SORT_OPTIONS.find((entry) => entry.sort === sort)!.param)
  const query = params.toString()
  return query ? `/itens?${query}` : '/itens'
}

/** The words a search looks for: lower case and without accents, each of them must be found. */
export function searchWords(search: string): string[] {
  return search.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean)
}
