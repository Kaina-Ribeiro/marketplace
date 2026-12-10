// The checkout of an item or kit (task 3.3), for who is logged in; `?qtd=` is the quantity chosen on
// the item's page. A slug that is not for sale here answers 404.
import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { PurchaseItem } from '@/features/catalog/components/PurchaseItem'
import { perUnit } from '@/features/catalog/domain/card'
import { CheckoutPage } from '@/features/orders/components/CheckoutPage'
import { checkoutHref, parseQuantity } from '@/features/orders/domain/checkout'
import { getCheckout } from '@/features/orders/server/queries'
// Its screen's stylesheets, on top of index.css (src/styles/index.css says why).
import '@/styles/login.css'
import '@/styles/checkout.css'

export const metadata: Metadata = { title: 'Finalizar compra', robots: { index: false } }

/** The checkout page. */
export default async function CheckoutRoute({
  params,
  searchParams,
}: PageProps<'/comprar/[slug]'>) {
  const [{ slug }, { qtd }] = await Promise.all([params, searchParams])
  const quantity = parseQuantity(qtd) ?? 1
  const checkout = await getCheckout(await getCurrentUser(), slug).catch((error) =>
    answerAccessError(error, checkoutHref(slug, quantity)),
  )
  if (!checkout) notFound()
  const { item, minOrderCents, termsVersion, lastNick } = checkout
  return (
    <CheckoutPage
      slug={item.slug}
      itemCard={<PurchaseItem item={item} />}
      unitCents={item.priceCents}
      unitNote={item.kind === 'kit' ? 'o kit inteiro' : perUnit(item.saleUnit)}
      stock={item.availableStock}
      initialQuantity={quantity}
      minOrderCents={minOrderCents}
      termsVersion={termsVersion}
      lastNick={lastNick}
      checkoutKey={randomUUID()}
    />
  )
}
