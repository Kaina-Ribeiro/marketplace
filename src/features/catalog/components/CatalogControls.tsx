'use client'
// The catalog's controls (Catalogo.dc.html script): categories, quality, order, search and the
// pills that undo them. Every control writes the address (`/itens?…`) and the server answers with
// the new list, so back, forward and a shared link restore it. Categories, qualities and pills are
// real links and the search is a real form: they work without JavaScript and open in a new tab.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react'
import { PillCloseIcon, SearchIcon } from '@/lib/ui/icons'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import { qualityClass, qualityLabel } from '../domain/card'
import {
  catalogHref,
  cleanSearch,
  EMPTY_FILTERS,
  MAX_SEARCH_LENGTH,
  QUALITY_PARAMS,
  SORT_OPTIONS,
  type CatalogFilters,
} from '../domain/filters'

/** Wait after the last letter before the list follows the search box. */
const TYPING_PAUSE_MS = 250
const RESULTS_ID = 'todos'
const COUNT_ID = 'contagem'
const SEARCH_ID = 'busca'
const HOT_SEARCHES = ['Cristais', 'Pérolas', 'Pets', 'Kit Ronin']

type Go = (
  change: Partial<CatalogFilters>,
  options?: { replace?: boolean; toResults?: boolean },
) => void

const CatalogContext = createContext<{ filters: CatalogFilters; go: Go } | null>(null)

/** Brings the results into view when they are lower than `lowest` of the window or above it: true when it did. */
function scrollToResults(lowest = 0.5, behavior: ScrollBehavior = 'smooth') {
  const results = document.getElementById(RESULTS_ID)
  if (!results) return false
  const top = results.getBoundingClientRect().top
  if (top >= 0 && top <= window.innerHeight * lowest) return false
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollBy({ top: top - 24, behavior: reduce ? 'instant' : behavior })
  return true
}

/** "3 itens à venda" takes the focus, so a screen reader says it. */
function focusCount() {
  document.getElementById(COUNT_ID)?.focus({ preventScroll: true })
}

/** The address the browser's back or forward button opened while no catalog was on the screen. */
let cameBackTo = ''
let catalogOnScreen = false
if (typeof window !== 'undefined')
  window.addEventListener('popstate', () => {
    cameBackTo = catalogOnScreen ? '' : window.location.href
  })

/**
 * Arriving with a search (from the home, a shared link): on a phone the results are under the fold, and
 * "Buscar" seemed to do nothing. Who comes back from an item stays where they were.
 */
function useResultsOnArrival(hasSearch: boolean) {
  const searched = useRef(hasSearch)
  useEffect(() => {
    catalogOnScreen = true
    const frame = requestAnimationFrame(() => {
      const cameBack = cameBackTo === window.location.href
      cameBackTo = ''
      if (!searched.current || cameBack || window.scrollY > 0) return
      if (scrollToResults(0.75, 'instant')) focusCount()
    })
    return () => {
      catalogOnScreen = false
      cancelAnimationFrame(frame)
    }
  }, [])
}

/**
 * Shares the filters and the way to change them. The control that was used shows its new state at
 * once; the list follows when the server answers.
 */
export function CatalogProvider({
  filters,
  children,
}: {
  filters: CatalogFilters
  children: ReactNode
}) {
  const router = useRouter()
  const [current, setCurrent] = useOptimistic(filters)
  const [, startTransition] = useTransition()
  // What the next change builds on, even when two come before the server answers.
  const latest = useRef(current)
  useEffect(() => {
    latest.current = current
  }, [current])

  const go = useCallback<Go>(
    (change, { replace = false, toResults = false } = {}) => {
      const next = { ...latest.current, ...change }
      const href = catalogHref(next)
      if (href !== catalogHref(latest.current)) {
        latest.current = next
        startTransition(() => {
          setCurrent(next)
          if (replace) router.replace(href, { scroll: false })
          else router.push(href, { scroll: false })
        })
      }
      if (toResults)
        requestAnimationFrame(() => {
          // After a search the focus goes along, and the keyboard of the phone leaves the results.
          if (scrollToResults() && change.search !== undefined) focusCount()
        })
    },
    [router, setCurrent],
  )
  useResultsOnArrival(Boolean(filters.search))
  const value = useMemo(() => ({ filters: current, go }), [current, go])
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

function useCatalog() {
  const value = useContext(CatalogContext)
  if (!value) throw new Error('useCatalog needs CatalogProvider')
  return value
}

/** On small screens the options are a row that scrolls: keeps the one that is on inside it. */
function useCurrentInView(selected: string | null) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const current = row.current?.querySelector<HTMLElement>('[aria-current]')
    if (!row.current || !current) return
    const box = row.current.getBoundingClientRect()
    const option = current.getBoundingClientRect()
    if (option.left >= box.left && option.right <= box.right) return
    row.current.scrollLeft += option.left - box.left - (box.width - option.width) / 2
  }, [selected])
  return row
}

/** A link that changes the filters: the address for the browser, `go` for a plain click. */
function FilterLink({
  change,
  toResults,
  onGo,
  ...props
}: {
  change: Partial<CatalogFilters>
  toResults?: boolean
  onGo?: () => void
  className?: string
  'aria-label'?: string
  'aria-current'?: 'true'
  children: ReactNode
}) {
  const { filters, go } = useCatalog()
  return (
    <Link
      {...props}
      href={catalogHref({ ...filters, ...change })}
      scroll={false}
      prefetch={false}
      onNavigate={(event) => {
        event.preventDefault()
        go(change, { toResults })
        onGo?.()
      }}
    />
  )
}

/** The search box with "Mais buscados": the list follows the typing, Enter goes to it. */
export function CatalogSearch() {
  const { filters, go } = useCatalog()
  const [text, setText] = useState(filters.search)
  // The search the box last agreed on with the address: when the address changes on its own (back,
  // a chip, a pill), the box follows; while the person types, it does not.
  const [agreed, setAgreed] = useState(filters.search)
  if (filters.search !== agreed) {
    setAgreed(filters.search)
    setText(filters.search)
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const box = useRef<HTMLFormElement>(null)
  useTypedEarly(box)
  // One history entry per search, not one per letter.
  const typing = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])

  const send = (value: string, toResults = false) => {
    clearTimeout(timer.current)
    const search = cleanSearch(value)
    setAgreed(search)
    go({ search }, { replace: typing.current, toResults })
    typing.current = !toResults
  }

  return (
    <>
      <form
        ref={box}
        action="/itens"
        className="ct-find"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          send(text, true)
        }}
      >
        <label className="ct-search">
          <span className="ct-lupa">
            <SearchIcon />
          </span>
          <span className="sr-only">Buscar itens</span>
          <input
            id={SEARCH_ID}
            type="search"
            name="q"
            className="ct-q"
            placeholder="Buscar cristais, pérolas, pets, armas…"
            autoComplete="off"
            maxLength={MAX_SEARCH_LENGTH}
            value={text}
            onChange={(event) => {
              const { value } = event.target
              setText(value)
              clearTimeout(timer.current)
              timer.current = setTimeout(() => send(value), TYPING_PAUSE_MS)
            }}
            onBlur={() => {
              typing.current = false
            }}
          />
        </label>
        {/* Without JavaScript, a search keeps the other filters. */}
        {[...new URL(catalogHref({ ...filters, search: '' }), 'http://x').searchParams].map(
          ([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ),
        )}
        <button type="submit" className="btn btn-cta ct-go">
          <SearchIcon />
          Buscar
        </button>
      </form>
      <div className="ct-hot">
        <span>Mais buscados:</span>
        {HOT_SEARCHES.map((search) => (
          <FilterLink key={search} change={{ search }} toResults className="ct-chip">
            {search}
          </FilterLink>
        ))}
      </div>
    </>
  )
}

/** The categories of the parchment; clicking the one that is on shows everything again. */
export function CatalogCategories({
  categories,
}: {
  categories: { slug: string; name: string; icon: string | null }[]
}) {
  const { filters } = useCatalog()
  const row = useCurrentInView(filters.category)
  return (
    <div className={`kparch ct-parch${filters.category ? ' has-f' : ''}`}>
      <div className="ct-cath">
        <strong>Categorias</strong>
        <span>Escolha o tipo de item e veja o estoque</span>
      </div>
      <div ref={row} className="ct-cats" role="group" aria-label="Filtrar por categoria">
        {categories.map((category) => {
          const on = filters.category === category.slug
          return (
            <FilterLink
              key={category.slug}
              change={{ category: on ? null : category.slug }}
              toResults
              className="catb"
              aria-current={on ? 'true' : undefined}
            >
              <span className="islot">
                <span className="in">
                  {category.icon ? <img src={category.icon} alt="" loading="lazy" /> : null}
                </span>
              </span>
              <strong>{category.name}</strong>
            </FilterLink>
          )
        })}
      </div>
    </div>
  )
}

/** The bar over the results: quality and order. */
export function CatalogBar() {
  const { filters, go } = useCatalog()
  const row = useCurrentInView(filters.quality)
  const sort = useRef<HTMLLabelElement>(null)
  useTypedEarly(sort)
  return (
    <div className="ct-bar">
      <div className="ct-qrow" role="group" aria-label="Filtrar por qualidade">
        <span className="ct-lab">Qualidade</span>
        <div ref={row} className="ct-qs">
          <FilterLink
            change={{ quality: null }}
            className="ct-qb"
            aria-current={filters.quality === null ? 'true' : undefined}
          >
            Todas
          </FilterLink>
          {QUALITY_PARAMS.map(({ quality }) => (
            <FilterLink
              key={quality}
              change={{ quality }}
              className={`ct-qb ${qualityClass(quality)}`}
              aria-current={filters.quality === quality ? 'true' : undefined}
            >
              <i />
              {qualityLabel(quality)}
            </FilterLink>
          ))}
        </div>
      </div>
      <label ref={sort} className="ct-sel">
        <span>Ordenar por</span>
        <select
          value={filters.sort}
          onChange={(event) => {
            const option = SORT_OPTIONS.find((entry) => entry.sort === event.target.value)
            if (option) go({ sort: option.sort })
          }}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.sort} value={option.sort}>
              {option.label}
            </option>
          ))}
        </select>
        <svg className="ct-chev" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M6 9l6 6l6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </label>
    </div>
  )
}

/** The filters that are on, each with an X that takes it off. */
export function CatalogPills({ categoryName }: { categoryName: string | null }) {
  const { filters } = useCatalog()
  return (
    <>
      {filters.category && categoryName ? (
        <span className="vpill">
          <b>{categoryName}</b>
          <FilterLink change={{ category: null }} aria-label="Tirar o filtro de categoria">
            <PillCloseIcon />
          </FilterLink>
        </span>
      ) : null}
      {filters.search ? (
        <span className="vpill ct-tpill">
          <b>“{filters.search}”</b>
          <FilterLink
            change={{ search: '' }}
            onGo={() => document.getElementById(SEARCH_ID)?.focus()}
            aria-label="Limpar a busca"
          >
            <PillCloseIcon />
          </FilterLink>
        </span>
      ) : null}
      {filters.quality ? (
        <span className="vpill">
          <b>{qualityLabel(filters.quality)}</b>
          <FilterLink change={{ quality: null }} aria-label="Tirar o filtro de qualidade">
            <PillCloseIcon />
          </FilterLink>
        </span>
      ) : null}
    </>
  )
}

/** "Ver todos os itens" of the empty state: takes every filter off and keeps the order. */
export function CatalogReset() {
  const { category, quality, search } = EMPTY_FILTERS
  return (
    <FilterLink change={{ category, quality, search }} className="vchip all ct-reset">
      Ver todos os itens
    </FilterLink>
  )
}
