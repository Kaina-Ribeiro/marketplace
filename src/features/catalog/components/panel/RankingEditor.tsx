'use client'
// The owner's best sellers (the panel prototype, #ranking-dona): gold, silver and bronze for the first three. Every
// press changes the list on the screen at once and saves it whole; presses in a row are saved one after the other.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { useToast } from '@/lib/ui/panel/Toast'
import { OFFLINE, useSend } from '@/lib/ui/panel/use-send'
import { Price } from '@/lib/ui/Price'
import { Slot } from '@/lib/ui/Slot'
import { qualityClass } from '../../domain/card'
import { MAX_RANKING } from '../../domain/panel-items'
import { movedInRanking, putBackInRanking } from '../../domain/ranking'
import { updateRanking } from '../../server/panel-actions'
import type { PanelItem } from '../../server/panel-items'

const METALS = ['mg', 'ms', 'mb'] as const

/** What a line says under the name. */
function Details({ category, active, availableStock }: PanelItem) {
  return (
    <span className="x">
      {category}
      {availableStock > 0 ? null : (
        <>
          , <span className="pn-out">esgotado</span>
        </>
      )}
      {/* It keeps its place, but the home does not show it [proposal]. */}
      {active ? null : (
        <>
          , <span className="pn-out">escondido</span>
        </>
      )}
    </span>
  )
}

/** The list; `items` are all of the store, and `ranked` the ids of the chosen ones in their order. */
export function RankingEditor({
  items,
  ranked,
}: {
  items: PanelItem[]
  ranked: readonly number[]
}) {
  const toast = useToast()
  const { pending, send } = useSend()
  const [ids, setIds] = useState(ranked)
  const saved = useRef(ranked)
  const [said, setSaid] = useState('')
  const box = useRef<HTMLDivElement>(null)
  /** What takes the focus when the list is drawn again, best first. */
  const focusNext = useRef<string[]>([])

  useEffect(() => {
    if (pending || ids === saved.current) return
    send(
      async () => {
        await updateRanking([...ids])
        saved.current = ids
      },
      () => {},
      // In the place of "saiu da lista": the end of the list is not on the screen.
      () => {
        setIds(saved.current)
        setSaid('')
        toast({ text: OFFLINE })
      },
    )
  })

  useLayoutEffect(() => {
    const next = focusNext.current
      .map((selector) => box.current!.querySelector<HTMLElement>(selector))
      .find(Boolean)
    focusNext.current = []
    next?.focus({ preventScroll: true })
  }, [ids])

  const byId = new Map(items.map((item) => [item.id, item]))
  const others = items
    .filter((item) => item.active && !ids.includes(item.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  function move(item: PanelItem, by: -1 | 1) {
    const next = movedInRanking(ids, item.id, by)
    const ways = by < 0 ? ['up', 'down'] : ['down', 'up']
    focusNext.current = ways.map((way) => `[data-item='${item.id}'] .is-${way}:not(:disabled)`)
    setIds(next)
    setSaid(`${item.name}: ${next.indexOf(item.id) + 1}º lugar`)
  }

  function takeOut(item: PanelItem) {
    focusNext.current = ['select', '.pn-x']
    setIds(ids.filter((id) => id !== item.id))
    toast({
      text: `${item.name} saiu da lista.`,
      undo: () => {
        focusNext.current = [`[data-item='${item.id}'] .pn-x:last-child`]
        setIds((now) => putBackInRanking(now, ids, item.id))
      },
    })
  }

  return (
    <div ref={box}>
      <div className="fl-card pn-rank">
        <ol>
          {ids.flatMap((id, index) => {
            const item = byId.get(id)
            if (!item) return []
            const metal = METALS[index]
            return (
              <li key={id} data-item={id} className={metal ? `is-top ${metal}` : undefined}>
                <span className="pos">{index + 1}º</span>
                <Slot
                  size={`pn-rk-slot ${qualityClass(item.quality)}`}
                  tone={metal}
                  src={item.image?.thumb}
                />
                <span className="pn-who">
                  <strong>{item.name}</strong> <Details {...item} />
                </span>
                <Price cents={item.priceCents} className="pn-rk-pr" />
                <span className="pn-mv">
                  <button
                    type="button"
                    className="pn-x is-up"
                    disabled={index === 0}
                    aria-label={`Subir ${item.name}`}
                    onClick={() => move(item, -1)}
                  >
                    <PanelIcon name="up" width={2.2} />
                  </button>
                  <button
                    type="button"
                    className="pn-x is-down"
                    disabled={index === ids.length - 1}
                    aria-label={`Descer ${item.name}`}
                    onClick={() => move(item, 1)}
                  >
                    <PanelIcon name="down" width={2.2} />
                  </button>
                  <button
                    type="button"
                    className="pn-x"
                    aria-label={`Tirar ${item.name} da lista`}
                    onClick={() => takeOut(item)}
                  >
                    <PanelIcon name="x" size={18} width={2.2} />
                  </button>
                </span>
              </li>
            )
          })}
        </ol>
        {ids.length >= MAX_RANKING ? (
          <div className="pn-add">
            <p className="pn-hint" tabIndex={-1}>
              A lista está cheia, com {MAX_RANKING} itens. Tire um para pôr outro.
            </p>
          </div>
        ) : others.length > 0 ? (
          <Add
            others={others}
            place={ids.length + 1}
            onAdd={(item) => {
              focusNext.current = ['.pn-add button', '.pn-add .pn-hint']
              setIds([...ids, item.id])
              setSaid(`${item.name}: ${ids.length + 1}º lugar`)
            }}
          />
        ) : null}
      </div>
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  )
}

/** The choice of one more item, for the first place that is free. */
function Add({
  others,
  place,
  onAdd,
}: {
  others: PanelItem[]
  place: number
  onAdd: (item: PanelItem) => void
}) {
  const [chosen, setChosen] = useState<number | null>(null)
  const item = others.find((one) => one.id === chosen) ?? others[0]!
  return (
    <div className="pn-add">
      <select
        className="pn-in"
        aria-label="Item para adicionar"
        value={item.id}
        onChange={(event) => setChosen(Number(event.target.value))}
      >
        {others.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <button type="button" className="pn-btn2" onClick={() => onAdd(item)}>
        Adicionar no {place}º lugar
      </button>
    </div>
  )
}
