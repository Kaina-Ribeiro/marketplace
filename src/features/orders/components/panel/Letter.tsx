'use client'
// An order as the letter that goes by the game's mail: who it is for, what goes in it and until when. The
// same letter is the open one of "Para enviar" and the one on the order's page (`alone`).
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { pieceRoleLabel, qualityClass, unbrokenName } from '@/features/catalog/domain/card'
import { pieceWell } from '@/features/catalog/domain/piece-picture'
import { formatBRL } from '@/lib/money'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { SendProblem } from '@/lib/ui/panel/SendProblem'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { Slot } from '@/lib/ui/Slot'
import {
  amountText,
  buyerSaid,
  goneText,
  paidText,
  panelOrderHref,
  stampOf,
  unitsOnly,
} from '../../domain/panel'
import type { PanelOrder } from '../../server/panel'
import { markShipped } from '../../server/panel-actions'
import { CancelDialog } from './dialogs'
import { Postmark } from './Postmark'

const COPIED_MS = 2_000

/** The nick, big, with the button that copies it: in the game it has to be exactly this one. */
function Nick({ nick, copies }: { nick: string; copies: boolean }) {
  const text = useRef<HTMLElement>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(nick)
      setCopied(true)
    } catch {
      // The browser refused: the nick is selected, one gesture away from being copied.
      getSelection()?.selectAllChildren(text.current!)
    }
  }
  return (
    <>
      <p className="pn-nick">
        <strong ref={text}>{nick}</strong>
        {copies ? (
          <button type="button" className="pn-copy" onClick={copy}>
            <PanelIcon name={copied ? 'check' : 'copy'} size={18} width={copied ? 2.6 : 1.9} />
            <span>{copied ? 'Nick copiado' : 'Copiar o nick'}</span>
          </button>
        ) : null}
      </p>
      <span className="sr-only" role="status">
        {copied ? 'Nick copiado' : ''}
      </span>
    </>
  )
}

/** What the buyer wrote last and nobody answered, or which order this is. */
function Said({ order, now }: { order: PanelOrder; now: string }) {
  const said = buyerSaid(order.lastMessage)
  if (said === null) {
    return <p className="pn-said">{`Pedido ${order.number}, ${paidText(order.paidAt!, now)}`}</p>
  }
  if (said === 'photo') return <p className="pn-said">{order.buyerName} mandou uma foto.</p>
  return (
    <p className="pn-said">
      {order.buyerName} escreveu: <q>{said.text}</q>
    </p>
  )
}

type SendProps = {
  order: PanelOrder
  now: string
  alone: boolean
  /** `true` when it goes to the server, `false` when it was not marked after all. */
  onSending: (sending: boolean) => void
  onSent: () => void
}

/** "Marcar como enviado no correio do jogo", with the question before it: it cannot be taken back. */
function Send({ order, now, alone, onSending, onSent }: SendProps) {
  const toast = useToast()
  const { pending, problem, send } = useSend()
  const [asking, setAsking] = useState(false)
  const asked = useRef(false)
  const button = useRef<HTMLButtonElement>(null)
  const question = useRef<HTMLParagraphElement>(null)
  // Each of the two takes away the button that was pressed. The question is read before its answers, and
  // the phone shows both of them whole.
  useEffect(() => {
    if (asking) {
      question.current!.focus({ preventScroll: true })
      question.current!.parentElement!.scrollIntoView({ block: 'nearest' })
    } else if (asked.current) {
      button.current?.focus({ preventScroll: true })
    }
    asked.current = asking
  }, [asking])

  function mark() {
    if (pending) return
    onSending(true)
    send(
      () => markShipped(order.number),
      (answer) => {
        if (answer === 'done') return onSent()
        onSending(false)
        setAsking(false)
        toast({ text: goneText(order.number) })
      },
    )
  }

  if (asking) {
    return (
      <>
        <p className="pn-ask" ref={question} tabIndex={-1}>
          Você já mandou {unitsOnly(order)} para {order.nick}?{' '}
          <small>O comprador recebe o aviso no chat. Não dá para voltar atrás.</small>
        </p>
        <div className="pn-acts is-ask">
          <button
            type="button"
            className="btn btn-cta"
            aria-disabled={pending}
            // The second click of a double click on the button that was here is not an answer.
            onClick={(event) => {
              if (event.detail < 2) mark()
            }}
          >
            Sim, já mandei
          </button>
          <button
            type="button"
            className="pn-btn2"
            onClick={() => {
              if (pending) return
              onSending(false)
              setAsking(false)
            }}
          >
            Ainda não
          </button>
        </div>
        <SendProblem problem={problem} />
      </>
    )
  }
  return (
    <>
      {alone ? null : <Said order={order} now={now} />}
      <div className="pn-acts">
        {alone ? null : (
          <Link className="pn-btn2" href={panelOrderHref(order.number)}>
            Abrir o chat
          </Link>
        )}
        <button type="button" className="btn btn-cta" ref={button} onClick={() => setAsking(true)}>
          Marcar como enviado no correio do jogo
        </button>
      </div>
    </>
  )
}

/** Paid after the time was over, with the item already gone: what there is to do is give the Pix back. */
function GiveBack({ order }: { order: PanelOrder }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <p className="pn-said">
        O Pix venceu, foi pago depois e o item já tinha acabado. Devolva{' '}
        {formatBRL(order.totalCents)} para {order.buyerName}.
      </p>
      <div className="pn-acts">
        <button type="button" className="pn-btn2 is-bad" onClick={() => setAsking(true)}>
          Cancelar e devolver o Pix
        </button>
      </div>
      {asking ? <CancelDialog order={order} onClose={() => setAsking(false)} /> : null}
    </>
  )
}

/** The letter. `sent`: the stamp comes down and it leaves the pile. */
export function Letter({
  order,
  now,
  alone = false,
  sent = false,
  onSending = () => {},
  onSent,
}: Omit<SendProps, 'alone' | 'onSending'> &
  Partial<Pick<SendProps, 'alone' | 'onSending'>> & { sent?: boolean }) {
  const shown: PanelOrder = sent ? { ...order, status: 'shipped', shippedAt: now } : order
  const { status } = shown
  const quality = qualityClass(order.quality)
  const classes = ['pn-letter pn-parch', stampOf(shown, now).tone, sent && 'is-sent']
  return (
    <article className={classes.filter(Boolean).join(' ')} aria-label={`Pedido ${order.number}`}>
      <div className="pn-art">
        <Slot size={`pn-slot ${quality}`} tone="br" src={order.image?.thumb} />
        <span className="pn-qty" aria-hidden="true">
          {order.quantity}×
        </span>
      </div>
      <div className="pn-addr">
        <p className="pn-to">
          {status === 'paid_out_of_stock' ? 'Não enviar. Comprado por' : 'Para o personagem'}
        </p>
        <Nick nick={order.nick} copies={status === 'paid'} />
        <p className="pn-what">
          {unbrokenName(order.name)} <span>({amountText(order)})</span>
        </p>
        {order.kitPieces.length > 0 ? (
          <ul className="pn-pieces" aria-label="Peças do kit">
            {order.kitPieces.map((piece) => (
              <li key={piece.name}>
                <Slot
                  size={quality}
                  tone="br"
                  well={pieceWell(piece.role, piece.image, order.image)}
                />
                {piece.role ? pieceRoleLabel(piece.role) : piece.name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Postmark order={shown} now={now} />
      {status === 'paid' ? (
        <div className="pn-foot">
          <Send order={order} now={now} alone={alone} onSending={onSending} onSent={onSent} />
        </div>
      ) : status === 'paid_out_of_stock' ? (
        <div className="pn-foot">
          <GiveBack order={order} />
        </div>
      ) : null}
    </article>
  )
}
