'use client'
// The item chosen in the bag, on its parchment: the price, the stock and "Na loja", changed right there, and what
// the buyer reads. Beside the bag on the computer; on the phone, a sheet that comes up over it.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useState, type RefObject } from 'react'
import { brlInput } from '@/lib/money'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { SendProblem } from '@/lib/ui/panel/SendProblem'
import { Slot } from '@/lib/ui/Slot'
import { qualityClass, qualityLabel } from '../../domain/card'
import { itemHref } from '../../domain/item-page'
import { pieceLeft, saleFacts } from '../../domain/panel-items'
import { pieceWell } from '../../domain/piece-picture'
import type { PanelItem } from '../../server/panel-items'
import { MoneyField, StockField, StoreSwitch } from './fields'
import type { useItemEdits } from './use-item-edits'

/** A number typed over the one it shows: sent when it is left, or with Enter. */
function useTyped(value: string, send: (typed: string) => void) {
  const [typed, setTyped] = useState<string | null>(null)
  return {
    value: typed ?? value,
    onChange: setTyped,
    onBlur: () => {
      setTyped(null)
      if (typed !== null && typed !== value) send(typed)
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') event.currentTarget.blur()
    },
  }
}

type Edits = ReturnType<typeof useItemEdits>

function Price({ item, edits }: { item: PanelItem; edits: Edits }) {
  const field = useTyped(brlInput(item.priceCents), (typed) => edits.typePrice(item, typed))
  return <MoneyField {...field} aria-label={`Preço de ${item.name}`} enterKeyHint="done" />
}

function Stock({ item, edits }: { item: PanelItem; edits: Edits }) {
  const field = useTyped(String(item.availableStock), (typed) => edits.typeStock(item, typed))
  return (
    <StockField
      {...field}
      of={` de ${item.name}`}
      units={item.availableStock}
      onStep={(units) => edits.changeStock(item, units)}
      aria-label={`Estoque de ${item.name}`}
      enterKeyHint="done"
    />
  )
}

/** What the buyer reads, or the pieces of a kit with what is left of each one. */
function Facts({ item }: { item: PanelItem }) {
  if (item.kind === 'kit')
    return (
      <ul className="pn-kitl" aria-label="Peças do kit">
        {item.pieces.map((piece) => (
          <li key={piece.id}>
            <Slot
              size="pn-kitl-s"
              tone="br"
              well={pieceWell(piece.role, piece.image, item.image)}
            />
            <b>{piece.name}</b>
            <em>{pieceLeft(piece.stock)}</em>
          </li>
        ))}
      </ul>
    )
  const facts = saleFacts(item)
  if (facts.length === 0) return null
  return (
    <dl className="pn-facts">
      {facts.map(({ label, value }, index) => (
        <div key={index}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The parchment; `open` is the sheet of the phone (`narrow`). */
export function Parchment({
  item,
  edits,
  box,
  narrow,
  open,
  onClose,
}: {
  item: PanelItem
  edits: Edits
  box: RefObject<HTMLElement | null>
  narrow: boolean
  open: boolean
  onClose: () => void
}) {
  const { name, active, availableStock: left } = item
  const kit = item.kind === 'kit'
  const out = active && left <= 0
  const asSheet = narrow && open

  // The form opens with what was just typed here: it waits until that is saved.
  const router = useRouter()
  const [leaving, setLeaving] = useState(false)
  const form = `/painel/itens/${item.id}` as const
  const leave = useEffectEvent(() => router.push(form))
  useEffect(() => {
    if (leaving && !edits.pending) leave()
  }, [leaving, edits.pending])

  return (
    <section
      ref={box}
      className={`pn-sheet pn-parch ${qualityClass(item.quality)}${open ? ' is-open' : ''}`}
      role={asSheet ? 'dialog' : undefined}
      aria-modal={asSheet || undefined}
      aria-label={name}
    >
      <button type="button" className="pn-sheet-x" aria-label="Fechar" onClick={onClose}>
        <PanelIcon name="x" width={2.2} />
      </button>
      <div className="pn-stage">
        <span className="it-ring pn-r1" />
        <span className="pn-floor" />
        <Slot size="pn-big" tone="br" src={item.image?.full} />
      </div>
      <h2>{name}</h2>
      <p className="pn-meta">
        <span className="pn-gem">
          <i />
          {qualityLabel(item.quality)}
        </span>
        <span>{item.category}</span>
        {item.level === null ? null : <span>Nível {item.level}</span>}
      </p>
      <div className="pn-ctl">
        <div>
          <span className="pn-l">Preço</span>
          <Price key={item.id} item={item} edits={edits} />
        </div>
        <div className={out ? 'is-out' : undefined}>
          <span className="pn-l">{out ? 'Esgotado' : 'Estoque'}</span>
          {kit ? (
            <span className="pn-bykit">
              <b>{left}</b> {left === 1 ? 'kit' : 'kits'}
              <small>pelas peças</small>
            </span>
          ) : (
            <Stock key={item.id} item={item} edits={edits} />
          )}
        </div>
      </div>
      <SendProblem problem={edits.problem} />
      {out ? (
        <p className="pn-note is-out">
          Ninguém consegue comprar {kit ? 'enquanto faltar uma peça' : 'até você pôr estoque'}.
        </p>
      ) : null}
      <Facts item={item} />
      <div className="pn-sheet-ft">
        <StoreSwitch
          shown={active}
          label={`${name} na loja`}
          onChange={(next) => edits.changeShown(item, next)}
        />
        {active ? (
          <Link className="pn-see" href={itemHref(item)}>
            <PanelIcon name="eye" size={19} />
            Ver na loja
          </Link>
        ) : (
          <span className="pn-note">Não aparece na loja.</span>
        )}
        <Link
          className="pn-lbtn is-lg"
          href={form}
          onClick={(event) => {
            if (!edits.pending) return
            event.preventDefault()
            setLeaving(true)
          }}
        >
          <PanelIcon name="pen" size={18} width={2} />
          Editar o {kit ? 'kit' : 'item'}
        </Link>
      </div>
    </section>
  )
}
