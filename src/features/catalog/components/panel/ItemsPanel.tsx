'use client'
// "Itens" of the panel: the bag of the game, with the chosen item on its parchment (the panel prototype). What is
// on the screen comes from the server each time; here are only the tab, the search and which item is chosen.
import Link from 'next/link'
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { LeatherFrame } from '@/lib/ui/LeatherFrame'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { useToastPlace } from '@/lib/ui/panel/Toast'
import { useNarrow } from '@/lib/ui/panel/use-narrow'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import { bagOrder, countTabs, filterItems, inTab, type BagTab } from '../../domain/panel-items'
import type { PanelItem } from '../../server/panel-items'
import { BagCell } from './BagCell'
import { Parchment } from './Parchment'
import { useItemEdits } from './use-item-edits'

const TABS: readonly [BagTab, string][] = [
  ['all', 'Todos'],
  ['low', 'Estoque baixo'],
  ['hidden', 'Escondidos'],
]

/** The squares of a bag that is not full; the CSS hides the ones a screen has no row for. */
const SQUARES = 14

/** What is on a tab, in its order, as it was when the tab was opened. */
const openTab = (items: PanelItem[], tab: BagTab) => ({
  tab,
  order: bagOrder(items.filter((item) => inTab(item, tab))),
})

/**
 * A name that does not fit its two lines loses its start, not its end (`nameEnds`). Only the browser knows which
 * ones fit, so this is measured on the screen.
 */
function cutNames(grid: HTMLElement) {
  const names = [...grid.querySelectorAll<HTMLElement>('.pn-cell-n:has(.e)')]
  for (const name of names) name.classList.remove('is-cut')
  const long = names.filter((name) => name.scrollHeight > name.clientHeight + 2)
  for (const name of long) name.classList.add('is-cut')
}

/** Where an arrow, Home or End goes from square `at`, or null for any other key. */
function stepOf(key: string, at: number, columns: number, last: number): number | null {
  switch (key) {
    case 'ArrowRight':
      return at + 1
    case 'ArrowLeft':
      return at - 1
    case 'ArrowUp':
      return at - columns
    case 'ArrowDown':
      if (at + columns <= last) return at + columns
      return Math.floor(at / columns) < Math.floor(last / columns) ? last : at
    case 'Home':
      return 0
    case 'End':
      return last
    default:
      return null
  }
}

/** A square with nothing in it. */
const Pocket = () => (
  <li className="pn-blank" aria-hidden="true">
    <span className="pn-well" />
  </li>
)

/** The whole screen: title, "Novo kit" and "Novo item", the bag and the parchment. */
export function ItemsPanel({ items: saved }: { items: PanelItem[] }) {
  const edits = useItemEdits(saved)
  const { items } = edits
  const narrow = useNarrow()
  const [{ tab, order }, setTab] = useState(() => openTab(saved, 'all'))
  const [search, setSearch] = useState('')
  const [chosenId, setChosenId] = useState<number | null>(null)
  // On the phone the arrows walk without choosing; "new" is the square "Novo item".
  const [stop, setStop] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const bag = useRef<HTMLElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const find = useRef<HTMLInputElement>(null)
  useTypedEarly(bag)

  const placed = order.flatMap((id) => items.filter((item) => item.id === id))
  const added = tab === 'all' ? items.filter((item) => !order.includes(item.id)) : []
  const list = filterItems([...placed, ...added], { search })
  const chosen = list.find((item) => item.id === chosenId) ?? list[0]
  const counts = countTabs(items)
  const whole = tab === 'all' && search.trim() === ''
  const none = list.length === 0 && !whole
  const stops = [...list.map((item) => String(item.id)), ...(whole ? ['new'] : [])]
  const tabStop = stop && stops.includes(stop) ? stop : String(chosen?.id ?? 'new')
  const asSheet = narrow && sheetOpen && chosen !== undefined

  useToastPlace(asSheet ? 'sheet' : narrow ? null : 'over', asSheet ? sheet : bag)

  useLayoutEffect(() => cutNames(grid.current!))
  useEffect(() => {
    const cut = () => cutNames(grid.current!)
    void document.fonts.ready.then(() => grid.current && cut())
    addEventListener('resize', cut)
    return () => removeEventListener('resize', cut)
  }, [])

  // With the sheet open, the page behind it stays still, and the focus stays in the sheet and its message.
  const close = () => {
    flushSync(() => setSheetOpen(false))
    grid.current!.querySelector<HTMLElement>(`[data-id="${chosen!.id}"]`)?.focus({
      preventScroll: true,
    })
  }
  const onSheetKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key === 'Escape') return close()
    if (event.key !== 'Tab') return
    const stops = [
      ...document.querySelectorAll<HTMLElement>(
        '.pn-sheet :is(a, button:not(:disabled), input), .pn-toast.on button',
      ),
    ]
    const at = stops.indexOf(document.activeElement as HTMLElement)
    if (at >= 0 && (event.shiftKey ? at > 0 : at < stops.length - 1)) return
    event.preventDefault()
    stops.at(event.shiftKey ? -1 : 0)?.focus()
  })
  useEffect(() => {
    if (!asSheet) return
    const root = document.documentElement
    const onKey = (event: globalThis.KeyboardEvent) => onSheetKey(event)
    // The keyboard of the phone came up over the sheet: the field being typed stays in sight.
    const onScreen = () =>
      requestAnimationFrame(() => {
        if (root.classList.contains('is-typing'))
          document.activeElement?.closest('.pn-ctl')?.scrollIntoView({ block: 'center' })
      })
    root.classList.add('is-locked')
    document.addEventListener('keydown', onKey)
    visualViewport?.addEventListener('resize', onScreen)
    return () => {
      root.classList.remove('is-locked')
      document.removeEventListener('keydown', onKey)
      visualViewport?.removeEventListener('resize', onScreen)
    }
  }, [asSheet])

  function choose(item: PanelItem) {
    flushSync(() => {
      setChosenId(item.id)
      setStop(String(item.id))
      setSheetOpen(narrow)
    })
    if (narrow)
      sheet.current!.querySelector<HTMLElement>('.pn-sheet-x')!.focus({ preventScroll: true })
  }

  function showTab(next: BagTab) {
    setTab(openTab(items, next))
    setChosenId(null)
    setStop(null)
  }

  // One stop of Tab for the whole bag, however many items. On the computer the parchment follows the arrows; on
  // the phone it opens only with Enter or a touch.
  function walk(event: KeyboardEvent) {
    const cells = [...grid.current!.querySelectorAll<HTMLElement>('.pn-grid .pn-cell')]
    const at = cells.indexOf((event.target as HTMLElement).closest<HTMLElement>('.pn-cell')!)
    if (at < 0) return
    const top = cells[0]!.getBoundingClientRect().top
    const columns = cells.filter((cell) => cell.getBoundingClientRect().top === top).length
    const to = stepOf(event.key, at, columns, cells.length - 1)
    if (to === null) return
    event.preventDefault()
    const cell = cells[to]
    if (!cell) return
    const item = list[to]
    setStop(item ? String(item.id) : 'new')
    if (item && !narrow) setChosenId(item.id)
    cell.focus()
    cell.scrollIntoView({ block: 'nearest' })
  }

  return (
    <>
      <div className="pn-top">
        <h1 className="pn-h1">Itens</h1>
        <div className="pn-acts">
          <Link className="pn-btn2" href="/painel/itens/novo-kit">
            Novo kit
          </Link>
          <Link className="pn-lbtn is-lg" href="/painel/itens/novo">
            <PanelIcon name="plus" size={18} width={2.4} />
            Novo item
          </Link>
        </div>
      </div>
      <div className={`kwin pn-bag${none ? ' is-none' : ''}${asSheet ? ' is-sheet' : ''}`}>
        <button
          type="button"
          className="pn-dim"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => close()}
        />
        <div className="pn-bag-in">
          <section ref={bag} className="pn-bag-l" aria-label="Itens da loja">
            <div className="pn-bag-bar">
              <div className="pn-btabs" role="group" aria-label="Mostrar">
                {TABS.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={tab === value}
                    onClick={() => showTab(value)}
                  >
                    {label} <b>{counts[value]}</b>
                  </button>
                ))}
              </div>
              <div className="pn-bfind" onClick={() => find.current!.focus()}>
                <PanelIcon name="search" size={18} width={2.2} />
                <input
                  ref={find}
                  type="search"
                  placeholder="Buscar item"
                  aria-label="Buscar item"
                  enterKeyHint="search"
                  autoComplete="off"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    // "Buscar" of the phone's keyboard: the list is already there, so the keyboard goes away.
                    if (event.key === 'Enter' && narrow) event.currentTarget.blur()
                  }}
                />
                {search ? (
                  <button
                    type="button"
                    className="pn-bx"
                    aria-label="Limpar a busca"
                    onClick={() => setSearch('')}
                  >
                    <PanelIcon name="x" size={17} width={2.2} />
                  </button>
                ) : null}
              </div>
            </div>
            <div ref={grid} onKeyDown={walk}>
              {none ? (
                <div className="pn-void">
                  <ul className="pn-grid" aria-hidden="true">
                    {Array.from({ length: 15 }, (_, index) => (
                      <Pocket key={index} />
                    ))}
                  </ul>
                  <div className="pn-none">
                    <p>
                      {search.trim()
                        ? 'Nenhum item com esse nome.'
                        : tab === 'low'
                          ? 'Nenhum item com estoque baixo.'
                          : 'Nenhum item escondido.'}
                    </p>
                    <button
                      type="button"
                      className="pn-see"
                      onClick={() => {
                        flushSync(() => {
                          setSearch('')
                          showTab('all')
                        })
                        bag.current!.querySelector('button')!.focus({ preventScroll: true })
                      }}
                    >
                      Ver todos os itens
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="pn-grid" role="toolbar" aria-label="Itens">
                  {list.map((item) => (
                    <li key={item.id} role="none">
                      <BagCell
                        item={item}
                        chosen={item.id === chosen?.id}
                        narrow={narrow}
                        tabbable={tabStop === String(item.id)}
                        onChoose={() => choose(item)}
                      />
                    </li>
                  ))}
                  {whole ? (
                    <>
                      <li role="none">
                        <Link
                          className="pn-cell is-add"
                          href="/painel/itens/novo"
                          tabIndex={tabStop === 'new' ? 0 : -1}
                        >
                          <span className="pn-well">
                            <PanelIcon name="plus" size={30} width={2} />
                          </span>
                          <span className="pn-cell-n">Novo item</span>
                        </Link>
                      </li>
                      {Array.from({ length: Math.max(0, SQUARES - list.length) }, (_, index) => (
                        <Pocket key={index} />
                      ))}
                    </>
                  ) : null}
                </ul>
              )}
            </div>
          </section>
          <div className="pn-sheet-box">
            {chosen ? (
              <Parchment
                item={chosen}
                edits={edits}
                box={sheet}
                narrow={narrow}
                open={sheetOpen}
                onClose={close}
              />
            ) : null}
          </div>
        </div>
        <LeatherFrame />
      </div>
    </>
  )
}
