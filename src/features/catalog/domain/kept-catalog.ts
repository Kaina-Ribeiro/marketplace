// The catalog's kept addresses (task 6.4, src/lib/store-cache.ts). A page that reads the address's
// `?categoria=…` is drawn on every visit, so the server turns each list the filters can make into a path
// of its own, `/itens/<categoria>/<qualidade>/<ordem>` ("-" for "not filtered"), which is kept like any other
// page. The buyer never sees that path: the address bar keeps `/itens?categoria=perolas`.
//
// A search (`q`) is any text, so it is not kept: `/itens?q=…` is still the page drawn on each visit
// (src/app/(site)/itens/page.tsx), and so is an address with a value of a shape no filter has.
import { QUALITY_PARAMS, SORT_OPTIONS } from './filters'

/** A path part that filters nothing. */
export const NO_FILTER = '-'

/** A rewrite or a redirect of next.config.ts (the fields used here). */
type Condition = { type: 'query'; key: string; value?: string }
export type AddressRule = {
  source: string
  destination: string
  has?: Condition[]
  missing?: Condition[]
}

/** The shape of each filter's value in the address; another value is left to the page of each visit. */
const SHAPES = [
  { key: 'categoria', shape: '[a-z0-9]+(?:-[a-z0-9]+)*' },
  { key: 'qualidade', shape: QUALITY_PARAMS.map((entry) => entry.param).join('|') },
  { key: 'ordem', shape: SORT_OPTIONS.map((entry) => entry.param).join('|') },
] as const

/**
 * The rewrites (`beforeFiles`, so they come before the page of `/itens`): one for each set of the three filters
 * present, eight in all, none with a search. A filter absent from the address is "-" in the path.
 */
export function keptCatalogRewrites(): AddressRule[] {
  const rules: AddressRule[] = []
  for (let mask = 0; mask < 1 << SHAPES.length; mask++) {
    const present = SHAPES.filter((_, index) => mask & (1 << index))
    const absent = SHAPES.filter((_, index) => !(mask & (1 << index)))
    rules.push({
      source: '/itens',
      has: present.map(({ key, shape }) => ({ type: 'query', key, value: `(?<${key}>${shape})` })),
      missing: [...absent, { key: 'q' }].map(({ key }) => ({ type: 'query', key })),
      destination: `/itens/${SHAPES.map(({ key }) => (present.some((entry) => entry.key === key) ? `:${key}` : NO_FILTER)).join('/')}`,
    })
  }
  return rules
}

/** The kept path is not an address to share: typed by hand, it goes to the catalog. */
export const keptCatalogRedirect = {
  source: '/itens/:categoria/:qualidade/:ordem',
  destination: '/itens',
  permanent: false,
} as const

/** The path's parts as the address's filters, for parseFilters() (which ignores a value that does not exist). */
export function paramsOfKeptPath(parts: {
  categoria: string
  qualidade: string
  ordem: string
}): Record<string, string> {
  const params: Record<string, string> = {}
  for (const [key, value] of Object.entries(parts)) if (value !== NO_FILTER) params[key] = value
  return params
}
