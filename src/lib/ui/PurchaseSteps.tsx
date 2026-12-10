// The four steps of a purchase over the purchase screens (fl-steps), with the words of "Como
// funciona". Phones show only the current one, with a bar.
import type { CSSProperties } from 'react'
import { CheckIcon } from './icons'

const steps = [
  'Entre com Discord ou Google',
  'Escolha e informe o nick',
  'Pague com Pix',
  'Receba no correio',
]

/** The steps, with `now` (1 to 4) as the current one. */
export function PurchaseSteps({ now }: { now: 1 | 2 | 3 | 4 }) {
  const progress = { '--fl-p': `${(now / steps.length) * 100}%` } as CSSProperties
  return (
    <nav className="fl-steps" aria-label="Etapas da compra">
      <ol>
        {steps.map((step, index) => {
          const number = index + 1
          const current = number === now
          return (
            <li
              key={step}
              className={current ? 'is-now' : number < now ? 'is-done' : undefined}
              aria-current={current ? 'step' : undefined}
            >
              <span className="fl-sn">
                {number < now ? <CheckIcon size={16} width={2.6} /> : number}
              </span>
              <span className="fl-st">{step}</span>
            </li>
          )
        })}
      </ol>
      <p className="fl-steps-m" style={progress}>
        <span>
          Passo {now} de {steps.length}
        </span>
        <strong>{steps[now - 1]}</strong>
      </p>
    </nav>
  )
}
