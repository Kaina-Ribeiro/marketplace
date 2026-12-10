// "Por que comprar aqui" with "Como funciona" (#como): the order chat, the store card and the 4
// steps, copied word for word from the artboards (illustrative, not live data). The light that
// follows the mouse over each card is SpotGrid.
import { CheckIcon } from '@/lib/ui/icons'
import { BrandTile } from './parts'
import { SpotGrid } from './SpotGrid'

const STEPS = [
  { title: 'Entre com Discord ou Google', text: 'Um clique, sem criar senha.' },
  { title: 'Escolha e informe o nick', text: 'Digite o nick duas vezes, igual ao do jogo.' },
  { title: 'Pague com Pix', text: 'QR Code ou copia e cola, aprovado na hora.' },
  { title: 'Receba no correio', text: 'O vendedor envia e avisa você no chat.' },
]

const ORDER_STEPS = [
  { label: 'Pix aprovado', time: '14:02' },
  { label: 'Enviado no correio do jogo', time: '14:09' },
  { label: 'Entregue', time: '14:11' },
]

const FACTS = [
  { big: 'Pix', small: 'aprovado na hora' },
  { big: 'Correio', small: 'do jogo' },
  { big: '24 h', small: 'para avisar' },
]

/** The section. */
export function WhySection() {
  return (
    <section className="hm-why">
      <div className="hm-why-h">
        <h2 className="hm-h2">Por que comprar aqui</h2>
        <p className="hm-sub">Tudo o que acontece depois que você clica em comprar.</p>
      </div>
      <SpotGrid className="rs-bento">
        <div className="s-spot hm-chatcard">
          <div className="hm-chatcard-t">
            <span className="hm-kicker">Chat do pedido</span>
            <strong>Você fala com o vendedor até o item chegar</strong>
            <span>Cada passo do pedido aparece no mesmo lugar da conversa.</span>
          </div>
          <div className="hm-thread">
            <div className="hm-thread-hd">
              <span className="hm-avatar">
                L<span className="hm-online" />
              </span>
              <span className="hm-chat-who">
                <strong>Lumi</strong>
                <span>Pedido 1187, Pérola de Força nível 4</span>
              </span>
            </div>
            <ol className="hm-steps-done">
              {ORDER_STEPS.map((step, index) => (
                <li key={step.label}>
                  {index < ORDER_STEPS.length - 1 ? (
                    <span aria-hidden="true" className="hm-step-line" />
                  ) : null}
                  <span className="hm-step-ok">
                    <CheckIcon />
                  </span>
                  <strong>{step.label}</strong>
                  <span className="hm-step-time">{step.time}</span>
                </li>
              ))}
            </ol>
            <div className="hm-write">
              Escreva para o vendedor
              <span aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24">
                  <path
                    d="M4 12l16-8l-6 16l-2.5-6.5z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>
          </div>
        </div>
        <div className="s-spot s-spot-w hm-storecard">
          <span className="hm-store-id">
            <BrandTile />
            <span>
              <strong>Baú Estelar</strong>
              <span>Loja independente de itens do Orbelia</span>
            </span>
          </span>
          <span className="hm-facts">
            {FACTS.map((fact) => (
              <span key={fact.big}>
                <strong>{fact.big}</strong>
                <span>{fact.small}</span>
              </span>
            ))}
          </span>
        </div>
        <div id="como" className="s-spot hm-how">
          <div className="hm-how-h">
            <strong>Como funciona</strong>
            <span>Do Pix ao item no correio do jogo, em 4 passos.</span>
          </div>
          <div className="rs-steps">
            <span aria-hidden="true" className="hm-steps-line" />
            {STEPS.map((step, index) => (
              <div key={step.title} className="hm-step">
                <span className="hm-step-n">{index + 1}</span>
                <strong>{step.title}</strong>
                <span>{step.text}</span>
              </div>
            ))}
          </div>
        </div>
      </SpotGrid>
    </section>
  )
}
