'use client'
// The attributes of an item, as the table they become on its page: one line each, with a name and a value.
import { useId, useRef } from 'react'
import { flushSync } from 'react-dom'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import type { Attribute } from '../../domain/card'
import {
  MAX_ATTRIBUTE_LABEL_LENGTH,
  MAX_ATTRIBUTE_VALUE_LENGTH,
  MAX_ATTRIBUTES,
} from '../../domain/item-form'
import { FieldError, invalid } from './form-parts'

/** A line, with what tells it from the others while they come and go. */
export type AttributeRow = Attribute & { key: number }

/** The lines of an item; an empty one to start with when it has none. */
export const rowsOf = (attributes: Attribute[]): AttributeRow[] =>
  (attributes.length > 0 ? attributes : [{ label: '', value: '' }]).map((attribute, key) => ({
    ...attribute,
    key,
  }))

const PARTS = [
  { part: 'label', other: 'value', name: 'Nome', max: MAX_ATTRIBUTE_LABEL_LENGTH },
  { part: 'value', other: 'label', name: 'Valor', max: MAX_ATTRIBUTE_VALUE_LENGTH },
] as const

/** Whether the sentence under the table talks about this half of a line. */
function isWrong(row: AttributeRow, { part, other, max }: (typeof PARTS)[number]) {
  const typed = row[part].trim()
  return typed ? typed.length > max : row[other].trim() !== ''
}

export function AttributeFields({
  rows,
  error,
  onChange,
}: {
  rows: AttributeRow[]
  /** One sentence for the whole table (checkItemForm). */
  error: string | undefined
  onChange: (rows: AttributeRow[]) => void
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const adding = useRef<HTMLButtonElement>(null)

  function add() {
    const key = Math.max(-1, ...rows.map((row) => row.key)) + 1
    flushSync(() => onChange([...rows, { key, label: '', value: '' }]))
    const lines = box.current!.querySelectorAll<HTMLElement>('.pn-attr')
    lines[lines.length - 1]!.querySelector('input')!.focus()
  }
  function remove(gone: AttributeRow) {
    flushSync(() => onChange(rows.filter((row) => row !== gone)))
    adding.current!.focus({ preventScroll: true })
  }

  return (
    <>
      <div ref={box} className="pn-attrs">
        {rows.map((row, at) => (
          <div key={row.key} className="pn-attr">
            {PARTS.map((half) => (
              <input
                key={half.part}
                placeholder={half.name}
                aria-label={`${half.name} do atributo ${at + 1}`}
                autoComplete="off"
                value={row[half.part]}
                {...invalid(id, isWrong(row, half) ? error : undefined)}
                onChange={(event) =>
                  onChange(
                    rows.map((each) =>
                      each === row ? { ...each, [half.part]: event.target.value } : each,
                    ),
                  )
                }
              />
            ))}
            <button
              type="button"
              className="pn-x"
              aria-label={`Tirar o atributo ${at + 1}`}
              onClick={() => remove(row)}
            >
              <PanelIcon name="x" size={18} width={2.2} />
            </button>
          </div>
        ))}
        {/* The most an item takes: past it there is nothing to add. */}
        <button
          ref={adding}
          type="button"
          className="pn-attr-add"
          disabled={rows.length >= MAX_ATTRIBUTES}
          onClick={add}
        >
          <PanelIcon name="plus" size={17} width={2.4} />
          Adicionar atributo
        </button>
      </div>
      <FieldError id={id} error={error} />
    </>
  )
}
