'use client'
// The form "Dados da loja" (the panel prototype, #loja-dona). The delivery time is the sentence the buyer reads, with
// its numbers changed inside it; the sentence is the one of ../../domain/store-hours.ts, never written here.
import { useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { copyrightYear, legalParts } from '@/features/shell/domain/footer'
import { wholeNumber } from '@/lib/form-fields'
import { StoreSaveBar } from '@/lib/ui/panel/StoreSaveBar'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import {
  checkStoreForm,
  storeFieldNames,
  storeFormOf,
  tidyStoreField,
  type StoreForm,
  type StoreFormErrors,
} from '../../domain/store-form'
import {
  deliveryTimePieces,
  deliveryTimeText,
  neverCloses,
  offHoursNotice,
  type DeliveryTime,
} from '../../domain/store-hours'
import { submitStore } from '../../server/panel-actions'

type Field = keyof StoreForm
type TimeField = keyof DeliveryTime

const timeFields: readonly TimeField[] = ['deliveryMinutes', 'opensAtHour', 'closesAtHour']
const timeLabels: Record<TimeField, string> = {
  deliveryMinutes: 'Enviar em até, em minutos',
  opensAtHour: 'A loja abre às, em horas',
  closesAtHour: 'A loja fecha às, em horas',
}

const errorsOf = (form: StoreForm): StoreFormErrors => {
  const checked = checkStoreForm(form)
  return 'errors' in checked ? checked.errors : {}
}

/** The numbers the sentence is written with: what was typed, or the last one while it is not a number. */
function timesOf(form: StoreForm, last: DeliveryTime): DeliveryTime {
  const read = (field: TimeField) => wholeNumber(form[field]) ?? last[field]
  return {
    deliveryMinutes: read('deliveryMinutes'),
    opensAtHour: read('opensAtHour'),
    closesAtHour: read('closesAtHour'),
  }
}

/** Keeps the last word of a sentence with the one before it: "das 9h" never breaks. */
const together = (text: string) => text.replace(/ (?=\S+$)/, ' ')

function FieldError({ field, text }: { field: Field; text: string | undefined }) {
  return text ? (
    <p className="co-err" id={`${field}-error`}>
      {text}
    </p>
  ) : null
}

/** The whole form; `opened` is what is saved now. */
export function StoreDataForm({ opened }: { opened: StoreForm }) {
  const toast = useToast()
  const box = useRef<HTMLFormElement>(null)
  useTypedEarly(box)
  const { pending, problem, send } = useSend()
  const [form, setForm] = useState(opened)
  const [times, setTimes] = useState(() =>
    timesOf(opened, { deliveryMinutes: 30, opensAtHour: 9, closesAtHour: 23 }),
  )
  /** The sentences on the screen: they come on "Salvar", and each one goes as soon as its field is right. */
  const [errors, setErrors] = useState<StoreFormErrors>({})

  function change(field: Field, value: string) {
    const next = { ...form, [field]: value }
    const now = errorsOf(next)
    setForm(next)
    setTimes(timesOf(next, times))
    setErrors(
      Object.fromEntries(
        Object.keys(errors).flatMap((name) => {
          const text = now[name as Field]
          return text ? [[name, text]] : []
        }),
      ),
    )
  }

  function leave(field: Field) {
    const tidy = tidyStoreField(form, field)
    if (tidy[field] !== form[field]) setForm(tidy)
    if (Object.keys(errors).length > 0) setErrors(errorsOf(tidy))
  }

  function showErrors(wrong: StoreFormErrors) {
    // On the screen before the focus gets there, so the sentence is read with the field.
    flushSync(() => setErrors(wrong))
    const first = (Object.keys(form) as Field[]).find((field) => wrong[field])
    const input = first && document.getElementById(`store-${first}`)
    input?.focus({ preventScroll: true })
    input?.scrollIntoView({ block: 'center' })
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const checked = checkStoreForm(form)
    if ('errors' in checked) return showErrors(checked.errors)
    const data = new FormData()
    for (const [field, name] of Object.entries(storeFieldNames))
      data.set(name, form[field as Field])
    send(
      () => submitStore(null, data),
      (answer) => {
        if ('errors' in answer) return setErrors(answer.errors)
        // As it was stored, unless something else was typed meanwhile.
        setForm((now) => (now === form ? storeFormOf(checked.values) : now))
        toast({ text: 'Dados da loja salvos.' })
      },
    )
  }

  const control = (field: Field) => ({
    id: `store-${field}`,
    value: form[field],
    autoComplete: 'off',
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
    onChange: (event: { target: { value: string } }) => change(field, event.target.value),
    onBlur: () => leave(field),
  })
  const number = (field: Field, inputMode: 'numeric' | 'decimal' = 'numeric') => ({
    ...control(field),
    inputMode,
    // For the browsers without `field-sizing`: as wide as its digits.
    size: Math.max(1, form[field].length),
  })
  const rule = (field: Field, texts: Omit<ComponentProps<typeof Rule>, 'children' | 'field'>) => (
    <Rule field={field} error={errors[field]} {...texts}>
      <input {...number(field, texts.before ? 'decimal' : 'numeric')} />
    </Rule>
  )
  const text = (field: Field, label: string, more: ComponentProps<'input'> = {}) => (
    <div className="pn-f">
      <label htmlFor={`store-${field}`}>{label}</label>
      <input className="pn-in" {...control(field)} {...more} />
      <FieldError field={field} text={errors[field]} />
    </div>
  )

  return (
    <form ref={box} className="pn-form" noValidate onSubmit={save}>
      <section className="pn-promise pn-parch">
        <h2>Prazo de entrega</h2>
        <p className="pn-say">
          {deliveryTimePieces(times).map((piece, index, pieces) => {
            if (typeof piece === 'string') return piece
            const isFirst =
              pieces.findIndex((one) => typeof one !== 'string' && one.number === piece.number) ===
              index
            return isFirst ? (
              <label key={piece.number} className="pn-fill">
                <input
                  className="pn-gap"
                  aria-label={timeLabels[piece.number]}
                  {...number(piece.number)}
                />
                <span>{piece.after.replace(' ', ' ')}</span>
              </label>
            ) : (
              <span key="again" className="pn-nb">
                {times[piece.number]}
                {piece.after}
              </span>
            )
          })}
        </p>
        {timeFields.map((field) => (
          <FieldError key={field} field={field} text={errors[field]} />
        ))}
        <p className="pn-where">
          {neverCloses(times)
            ? // The hours are in the sentence only to be changed [proposal].
              `Toque num número para mudar. O comprador lê “${deliveryTimeText(times)}” na página do item, na hora de comprar e no pedido.`
            : `Toque num número para mudar. O comprador lê esta frase na página do item, na hora de comprar e no pedido. Fora do horário, o chat avisa: “${together(offHoursNotice(times))}”.`}
        </p>
      </section>

      <section className="fl-card pn-paper pn-rules">
        <h2>Regras da compra</h2>
        {rule('minOrder', { label: 'Valor mínimo por compra', before: 'R$' })}
        {rule('pixExpiryMinutes', {
          label: 'O Pix vence em',
          help: 'Depois disso o item volta para o estoque.',
          after: 'minutos',
        })}
        {rule('autoConfirmDays', {
          label: 'Pedido enviado vira entregue em',
          help: 'Só se o comprador não confirmar antes.',
          after: 'dias',
        })}
      </section>

      <section className="fl-card pn-paper pn-firm">
        <h2>Contato e dados da empresa</h2>
        <div className="pn-fields">
          <div className="pn-row">
            {text('whatsappUrl', 'Link do WhatsApp', {
              placeholder: 'https://wa.me/55…',
              inputMode: 'url',
              autoCapitalize: 'off',
              spellCheck: false,
            })}
            {text('discordUrl', 'Link do Discord', {
              placeholder: 'https://discord.gg/…',
              inputMode: 'url',
              autoCapitalize: 'off',
              spellCheck: false,
            })}
          </div>
          <div className="pn-row">
            {text('legalName', 'Razão social')}
            {text('legalTaxId', 'CNPJ', { autoCapitalize: 'characters', spellCheck: false })}
          </div>
          <div className="pn-row">
            {text('legalCity', 'Cidade')}
            {text('legalEmail', 'E-mail', {
              inputMode: 'email',
              autoCapitalize: 'off',
              spellCheck: false,
            })}
          </div>
        </div>
        <FooterPreview form={form} />
      </section>

      <StoreSaveBar note="A loja muda assim que você salvar." problem={problem}>
        <button className="pn-lbtn is-lg" aria-disabled={pending}>
          Salvar dados da loja
        </button>
      </StoreSaveBar>
    </form>
  )
}

/** A line of "Regras da compra": what it is, and the number with what is around it. */
function Rule({
  field,
  label,
  help,
  before,
  after,
  error,
  children,
}: {
  field: Field
  label: string
  help?: string
  before?: string
  after?: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="pn-rule">
      <label htmlFor={`store-${field}`}>
        {label}
        {help ? <small>{help}</small> : null}
      </label>
      <span className="pn-val">
        <span className="pn-num">
          {before ? <span>{before}</span> : null}
          {children}
        </span>
        {after}
      </span>
      <FieldError field={field} text={error} />
    </div>
  )
}

/** How the foot of every page reads with what is typed. */
function FooterPreview({ form }: { form: StoreForm }) {
  const links = [form.whatsappUrl.trim() && 'WhatsApp', form.discordUrl.trim() && 'Discord'].filter(
    Boolean,
  )
  return (
    <div className="pn-night">
      <p>No rodapé de todas as páginas</p>
      <div>
        <span>© {copyrightYear(new Date())} Baú Estelar. Todos os direitos reservados.</span>
        <span>{legalParts(form).join(', ')}</span>
        <span className="l">
          {links.length > 0
            ? links.map((link) => <b key={link}>{link}</b>)
            : 'Sem link, o WhatsApp e o Discord não aparecem.'}
        </span>
      </div>
    </div>
  )
}
