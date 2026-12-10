'use client'
// The fields the parchment of the bag and the forms share: the price and the stock, typed over in place.
import { type ComponentProps } from 'react'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { MAX_STOCK } from '../../domain/item-form'

type InputProps = Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'size' | 'type'> & {
  value: string
  onChange: (typed: string) => void
}

/** As wide as its digits, where the browser has no `field-sizing` (panel-fields.css). */
function NumberInput({ value, onChange, ...input }: InputProps) {
  return (
    <input
      {...input}
      autoComplete="off"
      size={Math.max(1, value.length)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

/** "R$ 18,00", with the dashed line of what can be typed over. */
export function MoneyField(input: InputProps) {
  return (
    <label className="pn-num">
      <span>R$</span>
      <NumberInput inputMode="decimal" maxLength={12} {...input} />
    </label>
  )
}

/** The stock: minus, number, plus. `of` finishes the names of the buttons (" de Bênção Celeste"). */
export function StockField({
  of = '',
  units,
  onStep,
  ...input
}: InputProps & { of?: string; units: number; onStep: (units: number) => void }) {
  return (
    <span className="pn-step">
      <button
        type="button"
        aria-label={`Tirar 1 do estoque${of}`}
        disabled={units <= 0}
        onClick={() => onStep(units - 1)}
      >
        <PanelIcon name="minus" size={16} width={2.6} />
      </button>
      <NumberInput inputMode="numeric" maxLength={6} {...input} />
      <button
        type="button"
        aria-label={`Pôr mais 1 no estoque${of}`}
        disabled={units >= MAX_STOCK}
        onClick={() => onStep(units + 1)}
      >
        <PanelIcon name="plus" size={16} width={2.6} />
      </button>
    </span>
  )
}

/** "Na loja" or "Escondido". */
export function StoreSwitch({
  shown,
  onChange,
  label,
}: {
  shown: boolean
  onChange: (shown: boolean) => void
  label?: string
}) {
  return (
    <button
      type="button"
      className="pn-sw"
      role="switch"
      aria-checked={shown}
      aria-label={label}
      onClick={() => onChange(!shown)}
    >
      <i />
      <span>{shown ? 'Na loja' : 'Escondido'}</span>
    </button>
  )
}
