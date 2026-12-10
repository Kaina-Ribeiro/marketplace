'use client'
// "Trocar" of a kit's piece: the items that can be in that place, with the search of the bag. the panel prototype
// has the button and not what it opens [proposal].
import { useState, type CSSProperties } from 'react'
import { formatBRL } from '@/lib/money'
import { PanelDialog } from '@/lib/ui/panel/PanelDialog'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { Slot } from '@/lib/ui/Slot'
import { unbrokenName, type PieceRole } from '../../domain/card'
import { filterItems, pieceLeft } from '../../domain/panel-items'
import type { PieceItem } from '../../server/panel-items'

/** An item that may be a piece (getPieceOptions). */
export type PieceOption = PieceItem & { sellerId: number; category: string }

const TITLE: Record<PieceRole, string> = {
  outfit: 'Escolha a roupa',
  hat: 'Escolha o chapéu',
  weapon: 'Escolha a arma',
}

export function PiecePicker({
  role,
  current,
  options,
  onChoose,
  onClose,
}: {
  role: PieceRole
  current: PieceItem | undefined
  options: PieceOption[]
  /** Undefined leaves the place empty. */
  onChoose: (piece: PieceItem | undefined) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState('')
  const found = filterItems(
    options.map((option) => ({ ...option, availableStock: option.stock })),
    { search },
  )
  // Where the focus starts: on the list, so the phone does not open its keyboard over it.
  const first = options.find((option) => option.id === current?.id) ?? options[0]
  // As tall as the whole list, so the field stays where it is while the search leaves fewer.
  const tall = { '--rows': Math.max(2, options.length) } as CSSProperties
  return (
    <PanelDialog title={TITLE[role]} onClose={onClose}>
      <div className="pn-search">
        <PanelIcon name="search" size={18} width={2.2} />
        <input
          className="pn-in"
          type="search"
          placeholder="Buscar item"
          aria-label="Buscar item"
          enterKeyHint="search"
          autoComplete="off"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {found.length > 0 ? (
        <ul className="pn-pick" style={tall}>
          {found.map((piece) => (
            <li key={piece.id}>
              <button
                type="button"
                aria-pressed={piece.id === current?.id}
                data-first={piece.id === first?.id ? '' : undefined}
                onClick={() => onChoose(piece)}
              >
                <Slot size="pn-pick-s" tone="br" src={piece.image?.thumb} />
                <span>
                  <b>{unbrokenName(piece.name)}</b>
                  <small>
                    {formatBRL(piece.priceCents)}, {pieceLeft(piece.stock)}
                  </small>
                </span>
                {piece.id === current?.id ? <PanelIcon name="check" width={2.6} /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pn-pick-none" role="status" style={tall}>
          Nenhum item com esse nome.
        </p>
      )}
      <div className="pn-acts">
        {current ? (
          <button type="button" className="pn-btn2" onClick={() => onChoose(undefined)}>
            Tirar do kit
          </button>
        ) : null}
        <button type="button" className="pn-btn2" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </PanelDialog>
  )
}
