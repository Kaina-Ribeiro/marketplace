// One item in the bag: the picture framed in the colour of its quality, what is left of it on the corner, as in
// the game, its price and its name.
import { brlInput } from '@/lib/money'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { Slot } from '@/lib/ui/Slot'
import { qualityClass, qualityLabel } from '../../domain/card'
import { itemState, nameEnds } from '../../domain/panel-items'
import type { PanelItem } from '../../server/panel-items'

/** From here up the price is written smaller, so that it fits the square. */
const LONG_PRICE_CENTS = 100_000

/** The quantity; the dot when it is low, "Esgotado" across the picture, or the eye of a hidden one. */
function Tag({ item }: { item: PanelItem }) {
  const state = itemState(item)
  const low = state === 'low'
  return (
    <span className="pn-tag">
      {state === 'hidden' ? (
        <>
          <PanelIcon name="hidden" size={16} width={2.1} />
          <span className="sr-only">Escondido.</span>
        </>
      ) : state === 'soldOut' ? (
        'Esgotado'
      ) : (
        <>
          <span className="sr-only">Estoque{low ? ' baixo' : ''}: </span>
          {low ? <i /> : null}
          {item.availableStock.toLocaleString('pt-BR')}
          <span className="sr-only">.</span>
        </>
      )}
    </span>
  )
}

const STATE_CLASS = { onSale: '', low: ' is-low', soldOut: ' is-out', hidden: ' is-off' }

/** A square of the bag. `data-id` is how the arrows of the keyboard find it. */
export function BagCell({
  item,
  chosen,
  narrow,
  tabbable,
  onChoose,
}: {
  item: PanelItem
  chosen: boolean
  narrow: boolean
  tabbable: boolean
  onChoose: () => void
}) {
  const ends = nameEnds(item.name)
  return (
    <button
      type="button"
      className={`pn-cell${STATE_CLASS[itemState(item)]}`}
      data-id={item.id}
      tabIndex={tabbable ? 0 : -1}
      aria-haspopup={narrow ? 'dialog' : undefined}
      aria-pressed={narrow ? undefined : chosen}
      onClick={onChoose}
    >
      <span className="pn-cell-art">
        <Slot
          size={`pn-cell-slot ${qualityClass(item.quality)}`}
          tone="br"
          src={item.image?.thumb}
        />
        <Tag item={item} />
      </span>
      <span className={`pn-cell-pr${item.priceCents >= LONG_PRICE_CENTS ? ' is-long' : ''}`}>
        <small>R$</small> {brlInput(item.priceCents)}
      </span>
      <span className="pn-cell-n">
        {ends ? (
          <>
            <span>{ends.start}</span>
            <span className="e">
              <i>{ends.gap}</i>
              {ends.end}
            </span>
          </>
        ) : (
          item.name
        )}
      </span>
      <span className="sr-only">, {qualityLabel(item.quality)}</span>
    </button>
  )
}
