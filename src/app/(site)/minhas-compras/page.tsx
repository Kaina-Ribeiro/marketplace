import type { Metadata } from 'next'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { PurchasesPage } from '@/features/orders/components/PurchasesPage'
import { getPurchases } from '@/features/orders/server/order-page'
// Its screen's stylesheets, on top of index.css (src/styles/index.css says why).
import '@/styles/login.css'
import '@/styles/checkout.css'
import '@/styles/orders.css'
import '@/styles/reviews.css'

export const metadata: Metadata = { title: 'Minhas compras', robots: { index: false } }

/** "Minhas compras": every order of the account. */
export default async function PurchasesRoute() {
  const list = await getPurchases(await getCurrentUser()).catch((error) =>
    answerAccessError(error, '/minhas-compras'),
  )
  return <PurchasesPage {...list} />
}
