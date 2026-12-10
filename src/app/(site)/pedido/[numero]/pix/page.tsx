// The Pix page of an order (task 3.3, the part without the charge), for who may see the order. Another
// person's order and a number that does not exist answer the same 404.
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { PurchaseItem } from '@/features/catalog/components/PurchaseItem'
import { PixPage } from '@/features/orders/components/PixPage'
import { orderHref } from '@/features/orders/domain/order-page'
import { parseOrderNumber } from '@/features/orders/domain/order-number'
import { getPixPage } from '@/features/orders/server/queries'
// Its screen's stylesheets, on top of index.css (src/styles/index.css says why).
import '@/styles/login.css'
import '@/styles/checkout.css'

export const metadata: Metadata = { title: 'Pague com Pix', robots: { index: false } }

/** The Pix page. */
export default async function PixRoute({ params }: PageProps<'/pedido/[numero]/pix'>) {
  const { numero } = await params
  const number = parseOrderNumber(numero)
  if (number === null) notFound()
  const order = await getPixPage(await getCurrentUser(), number).catch((error) =>
    answerAccessError(error, `/pedido/${numero}/pix`),
  )
  // "Pix aprovado" of this page comes with the charge (task 3.4). Until then a paid order is on its own.
  const home = orderHref(number, order.status)
  if (home === `/pedido/${number}`) redirect(home)
  return <PixPage order={order} itemCard={<PurchaseItem item={order} />} />
}
