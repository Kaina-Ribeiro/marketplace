// The − and + buttons with the number between them (class `it-qty`): the item and kit pages and the
// checkout. The state is the caller's.
import { MinusIcon, PlusIcon } from './icons'

/** Goes from 1 to `max`; the group is named by `labelId` or, without one on the page, by `label`. */
export function QuantityStepper({
  quantity,
  max,
  onChange,
  labelId,
  label,
  className = '',
}: {
  quantity: number
  max: number
  onChange: (quantity: number) => void
  labelId?: string
  label?: string
  className?: string
}) {
  return (
    <div
      className={`it-qty ${className}`.trim()}
      role="group"
      aria-labelledby={labelId}
      aria-label={label}
    >
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        disabled={quantity <= 1}
        aria-label="Diminuir a quantidade"
      >
        <MinusIcon />
      </button>
      <output aria-live="polite">{quantity}</output>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= max}
        aria-label="Aumentar a quantidade"
      >
        <PlusIcon />
      </button>
    </div>
  )
}
