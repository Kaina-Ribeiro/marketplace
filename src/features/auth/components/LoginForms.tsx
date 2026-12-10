// The ways in: one button per provider that has keys here, and the demo accounts' form with
// DEMO_MODE=1. They are plain forms posting to server actions, so they work before the page's
// JavaScript loads.
import { Fragment } from 'react'
import { DiscordIcon } from '@/lib/ui/icons'
import { logInWithPassword, logInWithProvider } from '../server/actions'
import type { Provider } from '../server/provider-login'
import { GoogleIcon } from './GoogleIcon'

const buttons = {
  discord: {
    label: 'Entrar com Discord',
    className: 'btn en-dc',
    icon: <DiscordIcon size={22} color="currentColor" />,
  },
  google: { label: 'Entrar com Google', className: 'btn btn-line en-gg', icon: <GoogleIcon /> },
} as const

/** Every way to log in that this stage offers. */
export function LoginForms({
  providers,
  demo,
  returnPath,
}: {
  providers: Provider[]
  demo: boolean
  returnPath: string
}) {
  if (providers.length === 0 && !demo) {
    return (
      <p className="co-alert" role="alert">
        O login ainda não está disponível aqui.
      </p>
    )
  }
  return (
    <>
      {providers.length > 0 ? (
        <div className="en-btns">
          {providers.map((provider, index) => {
            const { label, className, icon } = buttons[provider]
            return (
              <Fragment key={provider}>
                {index > 0 ? (
                  <p className="en-or">
                    <span>ou</span>
                  </p>
                ) : null}
                <form action={logInWithProvider}>
                  <input type="hidden" name="provider" value={provider} />
                  <input type="hidden" name="voltar" value={returnPath} />
                  <button type="submit" className={className}>
                    {icon}
                    {label}
                  </button>
                </form>
              </Fragment>
            )
          })}
        </div>
      ) : null}
      {demo ? <DemoForm returnPath={returnPath} /> : null}
    </>
  )
}

/** E-mail and password of a seed account. No artboard draws it: the checkout's fields [proposal]. */
function DemoForm({ returnPath }: { returnPath: string }) {
  return (
    <form action={logInWithPassword} className="en-demo">
      <input type="hidden" name="voltar" value={returnPath} />
      <div className="co-field">
        <label htmlFor="login-email">E-mail</label>
        <input
          id="login-email"
          className="co-in"
          type="email"
          name="email"
          autoComplete="username"
          required
        />
      </div>
      <div className="co-field">
        <label htmlFor="login-password">Senha</label>
        <input
          id="login-password"
          className="co-in"
          type="password"
          name="senha"
          autoComplete="current-password"
          maxLength={128}
          required
        />
      </div>
      <button type="submit" className="btn btn-line">
        Entrar com a conta de teste
      </button>
    </form>
  )
}
