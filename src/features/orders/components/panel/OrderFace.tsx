// An order in one line: a closed letter of "Para enviar", and a row of the other lists.
import Link from 'next/link'
import { qualityClass, unbrokenName } from '@/features/catalog/domain/card'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { Slot } from '@/lib/ui/Slot'
import { amountText, panelOrderHref, rowWhen, type PanelView } from '../../domain/panel'
import type { PanelOrder } from '../../server/panel'

type Props = { order: PanelOrder; now: string; view: PanelView }

/** The small picture of what was bought. */
export function OrderSlot({ order }: { order: PanelOrder }) {
  return <Slot size={`pn-s56 ${qualityClass(order.quality)}`} tone="br" src={order.image?.thumb} />
}

/** Picture, nick, item and time; the button or the link goes around it. */
export function OrderFace({ order, now, view }: Props) {
  const when = rowWhen(order, now, view)
  return (
    <>
      <OrderSlot order={order} />
      <span>
        <strong>
          {order.nick}
          {order.hasNewMessage ? (
            <>
              {' '}
              <span className="pn-new">Mensagem nova</span>
            </>
          ) : null}
        </strong>{' '}
        <span className="x">
          {unbrokenName(order.name)} ({amountText(order)})
        </span>
      </span>{' '}
      <span className="pn-when">
        <b>{when.main}</b> {when.rest}
      </span>
      <span className="pn-go">
        <PanelIcon name={view === 'to_send' ? 'down' : 'forward'} size={18} width={2.2} />
      </span>
    </>
  )
}

/** A row that opens the order. */
export function OrderRow(props: Props) {
  return (
    <li>
      <Link className="pn-next" href={panelOrderHref(props.order.number)}>
        <OrderFace {...props} />
      </Link>
    </li>
  )
}
