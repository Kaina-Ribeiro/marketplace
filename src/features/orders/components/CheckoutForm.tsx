'use client'
// The form and the order summary of the checkout, which share the quantity. The errors follow what the
// person corrects after the first try (script of Checkout.dc.html); the server checks it all again.
import {
  startTransition,
  useActionState,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { stockLine } from '@/features/catalog/domain/card'
import { legalPages } from '@/features/legal/domain/legal-pages'
import { formatBRL } from '@/lib/money'
import { CheckIcon, InfoIcon, WarningIcon } from '@/lib/ui/icons'
import { Price } from '@/lib/ui/Price'
import { QuantityStepper } from '@/lib/ui/QuantityStepper'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import {
  alertText,
  checkForm,
  cleanNick,
  MAX_NICK_LENGTH,
  type CheckoutErrors,
} from '../domain/checkout'
import { placeOrder, type CheckoutAnswer } from '../server/actions'
import { LockIcon } from './icons'
import { Promises } from './Promises'

/** Sends the form. Without an answer the page stays as it is: sending it again never buys twice. */
async function send(previous: CheckoutAnswer | null, data: FormData): Promise<CheckoutAnswer> {
  try {
    return await placeOrder(previous, data)
  } catch (error) {
    // What fetch() throws when the connection drops. Anything else, the redirect included, goes on.
    if (!(error instanceof TypeError)) throw error
    return { errors: {}, alert: 'Não deu para enviar. Confira a internet e tente de novo.' }
  }
}

const fieldIds = { nick: 'co-n1', nickAgain: 'co-n2', level20: 'co-lv', terms: 'co-tm' } as const

/** Form and summary. */
export function CheckoutForm({
  slug,
  itemCard,
  unitCents,
  unitNote,
  stock,
  initialQuantity,
  minOrderCents,
  termsVersion,
  lastNick,
  checkoutKey,
}: {
  slug: string
  itemCard: ReactNode
  unitCents: number
  /** "por unidade", "o kit inteiro"; null for an item without a sale unit. */
  unitNote: string | null
  /** Units left; 0 shows the checkout sold out. */
  stock: number
  initialQuantity: number
  minOrderCents: number
  /** Null while the store has no terms: nobody can buy. */
  termsVersion: number | null
  lastNick: string
  checkoutKey: string
}) {
  const box = useRef<HTMLFormElement>(null)
  useTypedEarly(box)
  const [answer, submit, pending] = useActionState(send, null)
  const [chosen, setChosen] = useState(initialQuantity)
  const [nick, setNick] = useState(lastNick)
  const [nickAgain, setNickAgain] = useState('')
  const [leftNickAgain, setLeftNickAgain] = useState(false)
  const [level20, setLevel20] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState<number | null>(null)
  const [tried, setTried] = useState(false)
  /** The answer the person already reacted to by changing something. */
  const [seenAnswer, setSeenAnswer] = useState(answer)

  // The stock can drop while the page is open.
  const quantity = Math.max(1, Math.min(chosen, stock))
  const totalCents = unitCents * quantity
  // New terms untick the box: it was ticked for the old ones.
  const terms = termsVersion !== null && acceptedTerms === termsVersion
  const all = checkForm({ nick, nickAgain, level20, terms })
  const errors: CheckoutErrors = tried ? all : {}
  if (!tried && leftNickAgain && nickAgain !== '' && all.nickAgain) errors.nickAgain = all.nickAgain
  const nicksEqual = cleanNick(nick) !== '' && cleanNick(nick) === cleanNick(nickAgain)

  const low = stockLine(stock)
  const blocked =
    stock <= 0
      ? 'Esse item acabou de esgotar.'
      : termsVersion === null
        ? 'A loja ainda não está recebendo pedidos.'
        : null
  const alert =
    blocked ??
    (tried ? alertText(all) : null) ??
    (answer !== seenAnswer && !pending ? answer?.alert : null)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || blocked) return
    setTried(true)
    const [first] = Object.keys(all) as (keyof CheckoutErrors)[]
    if (first) {
      document.getElementById(fieldIds[first])?.focus()
      return
    }
    const data = new FormData(event.currentTarget)
    startTransition(() => submit(data))
  }

  return (
    <div className="fl-grid co-grid">
      <form
        ref={box}
        className="fl-card co-form"
        action={submit}
        onSubmit={onSubmit}
        onChange={() => setSeenAnswer(answer)}
        noValidate
        aria-labelledby="h-nick"
      >
        <input type="hidden" name="item" value={slug} />
        <input type="hidden" name="qtd" value={quantity} />
        <input type="hidden" name="chave" value={checkoutKey} />
        <section className="co-sec">
          <h2 className="co-h2" id="h-nick">
            Nick do personagem
          </h2>
          <p className="co-help">Digite o nick duas vezes, igual ao do jogo.</p>
          <div className="co-field">
            <label htmlFor="co-n1">Nick no Orbelia</label>
            <input
              id="co-n1"
              className="co-in"
              type="text"
              name="nick"
              value={nick}
              onChange={(event) => setNick(event.target.value)}
              maxLength={MAX_NICK_LENGTH}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Ex.: Rafa_OB"
              aria-invalid={Boolean(errors.nick)}
              aria-describedby="co-e1"
            />
            <FieldError id="co-e1" text={errors.nick} />
          </div>
          <div className="co-field">
            <label htmlFor="co-n2">Digite o nick de novo</label>
            <input
              id="co-n2"
              className={nicksEqual ? 'co-in is-ok' : 'co-in'}
              type="text"
              name="nick2"
              value={nickAgain}
              onChange={(event) => {
                setNickAgain(event.target.value)
                setLeftNickAgain(false)
              }}
              onBlur={() => setLeftNickAgain(true)}
              maxLength={MAX_NICK_LENGTH}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.nickAgain)}
              // A description is read even while its element is hidden.
              aria-describedby={nicksEqual ? 'co-ok' : 'co-e2'}
            />
            <FieldError id="co-e2" text={errors.nickAgain} />
            <p className="co-ok" id="co-ok" hidden={!nicksEqual}>
              <CheckIcon size={16} width={2.6} />
              <span>Os dois nicks estão iguais.</span>
            </p>
          </div>
          <p className="co-note">
            <InfoIcon />
            <span>
              Item entregue no nick que você informou não pode ser devolvido. Se perceber o erro,
              avise no chat antes da entrega.
            </span>
          </p>
        </section>
        <section className="co-sec" aria-labelledby="h-conf">
          <h2 className="co-h2" id="h-conf">
            Antes de pagar
          </h2>
          <label className={errors.level20 ? 'co-check is-err' : 'co-check'}>
            <input
              type="checkbox"
              id="co-lv"
              name="nivel"
              checked={level20}
              onChange={(event) => setLevel20(event.target.checked)}
              aria-invalid={Boolean(errors.level20)}
              aria-describedby="co-e3"
            />
            <span className="co-box" aria-hidden="true">
              <CheckIcon size={16} width={2.6} />
            </span>
            <span className="co-ct">
              <strong>Estou ciente que meu personagem é LV 20</strong>
              <span>O correio do Orbelia só libera a partir do nível 20.</span>
            </span>
          </label>
          <FieldError id="co-e3" text={errors.level20} />
          <label className={errors.terms ? 'co-check is-err' : 'co-check'}>
            <input
              type="checkbox"
              id="co-tm"
              name="termos"
              value={termsVersion ?? ''}
              checked={terms}
              onChange={(event) => setAcceptedTerms(event.target.checked ? termsVersion : null)}
              aria-invalid={Boolean(errors.terms)}
              aria-describedby="co-e4"
            />
            <span className="co-box" aria-hidden="true">
              <CheckIcon size={16} width={2.6} />
            </span>
            {/* In a new tab: leaving the page would lose what was typed. */}
            <span className="co-ct">
              <strong>
                Li e aceito os{' '}
                <a className="co-lnk" href={legalPages.terms.path} target="_blank">
                  Termos de compra
                </a>
              </strong>
              <span>
                Itens consumíveis não têm reembolso depois de entregues.{' '}
                <a className="co-lnk" href={legalPages.refund.path} target="_blank">
                  Política de reembolso
                </a>
              </span>
            </span>
          </label>
          <FieldError id="co-e4" text={errors.terms} />
        </section>
        <div className="co-pay mt-night">
          <p className="co-alert" role="alert" hidden={!alert}>
            <WarningIcon />
            <span>{alert}</span>
          </p>
          <div className="co-payrow">
            <div className="co-tot">
              <span>Total a pagar</span>
              <Price cents={totalCents} className="co-pr" />
            </div>
            {blocked ? (
              <button type="button" className="it-off co-go" disabled>
                {stock <= 0 ? 'Esgotado' : 'Pagar com Pix'}
              </button>
            ) : (
              <button
                type="submit"
                className="btn btn-cta btn-lg co-go"
                aria-disabled={pending}
                // Keeps the focus where it is: leaving the second nick shows its error, which would
                // push this button from under the pointer and lose the click.
                onMouseDown={(event) => event.preventDefault()}
              >
                Pagar com Pix
              </button>
            )}
          </div>
          <p className="co-next">
            <LockIcon />
            Na próxima tela aparece o QR Code e o código copia e cola.
          </p>
        </div>
      </form>
      <aside className="fl-side co-side" aria-labelledby="h-sum">
        <div className="fl-sum">
          <h2 className="fl-sh" id="h-sum">
            Seu pedido
          </h2>
          {itemCard}
          <dl className="fl-rows">
            <div>
              <dt>Preço</dt>
              <dd>
                {formatBRL(unitCents)}
                {unitNote ? <small>{unitNote}</small> : null}
              </dd>
            </div>
            <div>
              <dt>
                Quantidade
                {low?.low ? <small className="co-stk">{low.text}</small> : null}
              </dt>
              <dd>
                <QuantityStepper
                  quantity={quantity}
                  max={stock}
                  onChange={(next) => {
                    setChosen(next)
                    setSeenAnswer(answer)
                  }}
                  label="Quantidade"
                  className="co-qty"
                />
              </dd>
            </div>
            <div className="fl-total">
              <dt>Total</dt>
              <dd aria-live="polite">
                <Price cents={totalCents} className="fl-pr" />
              </dd>
            </div>
          </dl>
          <p className="fl-min">Pedido mínimo: {formatBRL(minOrderCents)}</p>
          <Promises />
        </div>
      </aside>
    </div>
  )
}

/** The sentence under a field; its `id` is always there for `aria-describedby`. */
function FieldError({ id, text }: { id: string; text: string | undefined }) {
  return (
    <p className="co-err" id={id} hidden={!text}>
      <WarningIcon />
      <span>{text}</span>
    </p>
  )
}
