// The login page (task 2.2): Entrar.dc.html from 600 px, EntrarCelular.dc.html below. The artboard
// draws it inside a purchase; who comes from another page gets the same box without the steps and
// the item [proposal].
import type { ReactNode } from 'react'
import { MailIcon } from '@/lib/ui/icons'
import { LineIcon } from '@/lib/ui/LineIcon'
import { PurchaseSteps } from '@/lib/ui/PurchaseSteps'
import { SkyShot } from '@/lib/ui/SkyShot'
import { SkyStars } from '@/lib/ui/SkyStars'
import type { LoginError } from '../domain/return-path'
import type { Provider } from '../server/provider-login'
import { LoginForms } from './LoginForms'

/** What went wrong, in words [proposal]. */
const errorText: Record<LoginError, string> = {
  falhou: 'Não deu para entrar. Tente de novo.',
  limite: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  senha: 'E-mail ou senha incorretos.',
  desativada: 'Essa conta foi desativada pela loja.',
}

/** The login page. */
export function LoginPage({
  purchase,
  providers,
  demo,
  returnPath,
  error,
}: {
  /** The item being bought and its price; null when the person is just logging in. */
  purchase: ReactNode
  /** The providers offered here; each one is a button. */
  providers: Provider[]
  /** Whether the demo accounts' e-mail and password form is shown (DEMO_MODE=1). */
  demo: boolean
  /** The checked path the person goes back to. */
  returnPath: string
  error: LoginError | null
}) {
  return (
    <div className="fl-main">
      <div className="fl-band" aria-hidden="true" />
      <div className={purchase ? 'it-wrap' : 'it-wrap en-plain'}>
        {purchase ? <PurchaseSteps now={1} /> : null}
        <div className="en-box">
          <div className="en-sky">
            <SkyStars />
            {purchase ? (
              <>
                <h2 className="en-kick">Você está comprando</h2>
                <div className="en-glass">{purchase}</div>
              </>
            ) : (
              <SkyShot className="en-shot" />
            )}
            <ul className="en-trust">
              <li>
                <LineIcon name="bolt" size={18} />
                <span>
                  <strong>Pix</strong> aprovado na hora
                </span>
              </li>
              <li>
                <MailIcon />
                <span>
                  <strong>Correio</strong> do jogo
                </span>
              </li>
              <li>
                <LineIcon name="clock" size={18} />
                <span>
                  <strong>24 h</strong> para avisar
                </span>
              </li>
            </ul>
          </div>
          <div className="en-form">
            <h1 className="fl-h1 en-h1">
              {purchase ? 'Entre para continuar a compra' : 'Entre com Discord ou Google'}
            </h1>
            <p className="fl-lead">Um clique, sem criar senha.</p>
            {error ? (
              <p className="co-alert" role="alert">
                {errorText[error]}
              </p>
            ) : null}
            <LoginForms providers={providers} demo={demo} returnPath={returnPath} />
            <div className="en-safe" role="note">
              <span className="en-safe-i">
                <LineIcon name="key" size={22} />
              </span>
              <div>
                <strong>Nunca pedimos senha do jogo.</strong>
                <span>Na compra, só o nick do personagem.</span>
              </div>
            </div>
            <p className="en-why">
              Usamos o Discord ou o Google só para guardar seus pedidos e o chat com o vendedor. A
              loja não vê a senha dessas contas.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
