// The login page (task 2.2). `?voltar=` is the page to go back to and `?erro=` why a login did not
// happen; Better Auth adds its own `?error=` when Discord or Google refuses.
import type { Metadata, Route } from 'next'
import { redirect } from 'next/navigation'
import { LoginPage } from '@/features/auth/components/LoginPage'
import { landingPath, loginErrorOf, safeReturnPath } from '@/features/auth/domain/return-path'
import { configuredProviders } from '@/features/auth/server/provider-login'
import { getCurrentUser } from '@/features/auth/server/session'
import { PurchaseItem } from '@/features/catalog/components/PurchaseItem'
import { itemOfPath, oneUnitLabel } from '@/features/catalog/domain/item-page'
import { getItemPage } from '@/features/catalog/server/item-page'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { env } from '@/lib/env'
import { Price } from '@/lib/ui/Price'
// Its screen's stylesheets, on top of index.css (src/styles/index.css says why).
import '@/styles/login.css'
import '@/styles/checkout.css'

export const metadata: Metadata = { title: 'Entrar', robots: { index: false } }

/** The item or kit whose page the person goes back to, when it can be bought now. */
async function itemBeingBought(returnPath: string) {
  const address = itemOfPath(returnPath)
  const gameServer = address && (await getCurrentGameServer())
  const item = gameServer && (await getItemPage(gameServer.id, address.kind, address.slug))
  return item && item.availableStock > 0 ? item : null
}

/** The login page; who is already logged in goes straight back. */
export default async function LoginRoute({ searchParams }: PageProps<'/entrar'>) {
  const { voltar, erro, error } = await searchParams
  const returnPath = safeReturnPath(voltar)
  const user = await getCurrentUser()
  // safeReturnPath checked it: a path of this site.
  if (user) redirect(landingPath(returnPath, user.role) as Route)

  const item = await itemBeingBought(returnPath)
  return (
    <LoginPage
      purchase={
        item && (
          <>
            <PurchaseItem item={item} />
            <div className="en-price">
              <span>{oneUnitLabel(item)}</span>
              <Price cents={item.priceCents} />
            </div>
          </>
        )
      }
      providers={configuredProviders(env.auth)}
      demo={env.demoMode}
      returnPath={returnPath}
      error={loginErrorOf({ erro, error })}
    />
  )
}
