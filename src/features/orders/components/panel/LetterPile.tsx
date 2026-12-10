'use client'
// "Para enviar": the pile of letters. One is open, the others are closed, and a letter that was sent leaves
// the pile before the next one opens.
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useToast } from '@/lib/ui/panel/Toast'
import type { PanelOrder } from '../../server/panel'
import { Letter } from './Letter'
import { OrderFace } from './OrderFace'

/** The stamp comes down and the letter leaves (pn-hit and pn-go of panel-orders.css). */
const LEAVE_MS = 1_450
/** Without movement the stamp only has to be seen. */
const STILL_MS = 700

/** A letter on its way out, with its place in the pile: held from the click on, as the server's list drops it. */
type Leaving = { order: PanelOrder; place: number; sent: boolean }

/** The pile, or what is in its place when there is nothing to send. */
export function LetterPile({ orders, now }: { orders: PanelOrder[]; now: string }) {
  const toast = useToast()
  const box = useRef<HTMLDivElement>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const [leaving, setLeaving] = useState<Leaving | null>(null)

  const dropped = leaving && !orders.some((order) => order.number === leaving.order.number)
  const pile = dropped ? orders.toSpliced(leaving.place, 0, leaving.order) : orders
  const open = leaving?.order ?? pile.find((order) => order.number === chosen) ?? pile[0]

  /** The focus goes to the open letter, or to what is in the place of the pile. */
  function focusOpen() {
    const target = box.current!.querySelector<HTMLElement>('.pn-copy') ?? box.current!
    target.focus({ preventScroll: true })
    box.current!.querySelector('.pn-letter')?.scrollIntoView({ block: 'nearest' })
  }
  function choose(number: number) {
    if (leaving) return
    flushSync(() => setChosen(number))
    focusOpen()
  }

  const onLeft = useEffectEvent(({ number, nick }: PanelOrder) => {
    flushSync(() => setLeaving(null))
    toast({ text: `Pedido ${number} enviado para ${nick}.` })
    // Not from under somebody who went on to something else.
    const { activeElement } = document
    if (activeElement === document.body || box.current!.contains(activeElement)) focusOpen()
  })
  const sent = leaving?.sent ? leaving.order : null
  useEffect(() => {
    if (!sent) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(() => onLeft(sent), still ? STILL_MS : LEAVE_MS)
    return () => clearTimeout(timer)
  }, [sent])

  return (
    <div ref={box} tabIndex={-1} className="pn-pile">
      {pile.length === 0 ? (
        <div className="pn-empty">
          <strong>Nada para enviar agora.</strong>
          <p>Quando um Pix for aprovado, o pedido aparece aqui com o nick e o item.</p>
        </div>
      ) : (
        <ol className="pn-mail">
          {pile.map((order, place) => (
            <li key={order.number}>
              {order === open ? (
                <Letter
                  order={order}
                  now={now}
                  sent={leaving?.sent}
                  onSending={(sending) =>
                    setLeaving(sending ? { order, place, sent: false } : null)
                  }
                  onSent={() => setLeaving({ order, place, sent: true })}
                />
              ) : (
                <button
                  type="button"
                  className="pn-next pn-parch"
                  onClick={() => choose(order.number)}
                >
                  <OrderFace order={order} now={now} view="to_send" />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
