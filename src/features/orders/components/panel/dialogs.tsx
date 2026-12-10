'use client'
// What the owner does with an order, each with its question. The words are the ones of the panel prototype;
// the one about a Pix that was given back later is a proposal.
import { useId, useState, type FormEvent } from 'react'
import { formatBRL } from '@/lib/money'
import { CheckIcon } from '@/lib/ui/icons'
import { PanelDialog } from '@/lib/ui/panel/PanelDialog'
import { SendProblem } from '@/lib/ui/panel/SendProblem'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { checkNicks, cleanNick, MAX_NICK_LENGTH, type NickErrors } from '../../domain/checkout'
import { goneText } from '../../domain/panel'
import type { PanelOrder } from '../../server/panel'
import {
  cancelPaidOrder,
  correctNick,
  markDelivered,
  markRefunded,
} from '../../server/panel-actions'

type Props = { order: PanelOrder; onClose: () => void }

/** Sends the answer to the question, closes it and says `done`, or that the order is no longer as it was. */
function useAnswer({ order, onClose }: Props, done: string) {
  const toast = useToast()
  const { pending, problem, send } = useSend()
  const answer = (action: () => Promise<'done' | 'refused'>) =>
    send(action, (result) => {
      onClose()
      toast({ text: result === 'done' ? done : goneText(order.number) })
    })
  return { pending, problem, answer }
}

/** "Já devolvi R$ 45,00 pelo Mercado Pago": the button of the question waits for it. */
function RefundedCheck({
  cents,
  checked,
  onChange,
}: {
  cents: number
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="co-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="co-box" aria-hidden="true">
        <CheckIcon size={16} width={2.6} />
      </span>
      <span className="co-ct">
        <strong>Já devolvi {formatBRL(cents)} pelo Mercado Pago</strong>
      </span>
    </label>
  )
}

/** "Cancelar e devolver o Pix" of an order that was paid. */
export function CancelDialog({ order, onClose }: Props) {
  const { pending, problem, answer } = useAnswer(
    { order, onClose },
    `Pedido ${order.number} cancelado.`,
  )
  const [refunded, setRefunded] = useState(false)
  const { status } = order
  if (status !== 'paid' && status !== 'shipped' && status !== 'paid_out_of_stock') return null
  return (
    <PanelDialog
      title={`Cancelar o pedido ${order.number} e devolver ${formatBRL(order.totalCents)}?`}
      onClose={onClose}
    >
      <ul>
        <li>{order.buyerName} vê o aviso no chat.</li>
        {status === 'paid' ? <li>O item volta para o estoque.</li> : null}
        <li>O pedido cancelado não volta a ficar ativo.</li>
      </ul>
      <RefundedCheck cents={order.totalCents} checked={refunded} onChange={setRefunded} />
      <SendProblem problem={problem} />
      <div className="pn-acts">
        <button
          type="button"
          className="pn-bad"
          disabled={!refunded}
          aria-disabled={pending}
          onClick={() => answer(() => cancelPaidOrder(order.number, status, true))}
        >
          Cancelar o pedido
        </button>
        <button type="button" className="pn-btn2" onClick={onClose}>
          Deixar como está
        </button>
      </div>
    </PanelDialog>
  )
}

/** "Já devolvi" of an order that was cancelled before the Pix went back [proposal]. */
export function RefundedDialog({ order, onClose }: Props) {
  const { pending, problem, answer } = useAnswer(
    { order, onClose },
    `Pix do pedido ${order.number} devolvido.`,
  )
  const [refunded, setRefunded] = useState(false)
  return (
    <PanelDialog
      title={`Você já devolveu ${formatBRL(order.totalCents)} para ${order.buyerName}?`}
      onClose={onClose}
    >
      <p>O comprador recebe o aviso no chat.</p>
      <RefundedCheck cents={order.totalCents} checked={refunded} onChange={setRefunded} />
      <SendProblem problem={problem} />
      <div className="pn-acts">
        <button
          type="button"
          className="pn-lbtn is-lg"
          disabled={!refunded}
          aria-disabled={pending}
          onClick={() => answer(() => markRefunded(order.number))}
        >
          Já devolvi
        </button>
        <button type="button" className="pn-btn2" onClick={onClose}>
          Ainda não
        </button>
      </div>
    </PanelDialog>
  )
}

/** "Marcar como entregue", when the buyer confirmed somewhere else. */
export function DeliveredDialog({ order, onClose }: Props) {
  const { pending, problem, answer } = useAnswer(
    { order, onClose },
    `Pedido ${order.number} entregue.`,
  )
  return (
    <PanelDialog title={`Marcar o pedido ${order.number} como entregue?`} onClose={onClose}>
      <p>
        Normalmente é o comprador que confirma. Use quando ele avisou por outro lugar que recebeu.
      </p>
      <SendProblem problem={problem} />
      <div className="pn-acts">
        <button
          type="button"
          className="pn-lbtn is-lg"
          aria-disabled={pending}
          onClick={() => answer(() => markDelivered(order.number))}
        >
          Marcar como entregue
        </button>
        <button type="button" className="pn-btn2" data-first onClick={onClose}>
          Cancelar
        </button>
      </div>
    </PanelDialog>
  )
}

/** One of the two fields, as in the checkout. `ok` is the line of two equal nicks. */
function NickField({
  label,
  value,
  onChange,
  error,
  ok,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  ok?: string
}) {
  const id = useId()
  const note = error ?? ok
  return (
    <div className="co-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={ok ? 'co-in is-ok' : 'co-in'}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={MAX_NICK_LENGTH}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-invalid={Boolean(error)}
        aria-describedby={note ? `${id}-note` : undefined}
      />
      {error ? (
        <p className="co-err" id={`${id}-note`} role="alert">
          {error}
        </p>
      ) : ok ? (
        <p className="co-ok" id={`${id}-note`}>
          <CheckIcon size={16} width={2.6} />
          <span>{ok}</span>
        </p>
      ) : null}
    </div>
  )
}

/** "Corrigir o nick": typed twice, with the words and the rules of the checkout. */
export function NickDialog({ order, onClose }: Props) {
  const toast = useToast()
  const { pending, problem, send } = useSend()
  const [nick, setNick] = useState(order.nick)
  const [again, setAgain] = useState('')
  const [errors, setErrors] = useState<NickErrors>({})
  const same = cleanNick(nick) !== '' && cleanNick(nick) === cleanNick(again)

  /** From the first error on, the sentences follow what is typed. */
  function type(nextNick: string, nextAgain: string) {
    setNick(nextNick)
    setAgain(nextAgain)
    if (errors.nick || errors.nickAgain) setErrors(checkNicks(nextNick, nextAgain))
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const wrong = checkNicks(nick, again)
    setErrors(wrong)
    const fields = event.currentTarget.querySelectorAll('input')
    if (wrong.nick) return fields[0]!.focus()
    if (wrong.nickAgain) return fields[1]!.focus()
    if (cleanNick(nick) === order.nick) return onClose()
    send(
      () => correctNick(order.number, { nick, nickAgain: again }),
      (result) => {
        if ('errors' in result) return setErrors(result.errors)
        onClose()
        const saved = `Nick do pedido ${order.number} salvo.`
        toast({ text: result.answer === 'done' ? saved : goneText(order.number) })
      },
    )
  }

  return (
    <PanelDialog title={`Corrigir o nick do pedido ${order.number}`} onClose={onClose}>
      <p>
        Copie do jeito que o comprador escreveu no chat. A correção fica registrada na conversa.
      </p>
      <form onSubmit={onSubmit} noValidate>
        <NickField
          label="Nick no Orbelia"
          value={nick}
          onChange={(value) => type(value, again)}
          error={errors.nick}
        />
        <NickField
          label="Digite o nick de novo"
          value={again}
          onChange={(value) => type(nick, value)}
          error={errors.nickAgain}
          ok={same ? 'Os dois nicks estão iguais.' : undefined}
        />
        <SendProblem problem={problem} />
        <div className="pn-acts">
          <button type="submit" className="pn-lbtn is-lg" aria-disabled={pending}>
            Salvar o nick
          </button>
          <button type="button" className="pn-btn2" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </PanelDialog>
  )
}
