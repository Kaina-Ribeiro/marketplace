// The page of an order with its chat (task 4.2), for who may see the order. Another person's order and a
// number that does not exist answer the same 404.
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { PurchaseItem } from '@/features/catalog/components/PurchaseItem'
import { OrderPage } from '@/features/orders/components/OrderPage'
import { orderHref } from '@/features/orders/domain/order-page'
import { parseOrderNumber } from '@/features/orders/domain/order-number'
import { getOrderPage } from '@/features/orders/server/order-page'
import { OrderReview } from '@/features/reviews/components/OrderReview'
import { getReviewBox } from '@/features/reviews/server/reviews'
// Its screen's stylesheets, on top of index.css (src/styles/index.css says why).
import '@/styles/login.css'
import '@/styles/checkout.css'
import '@/styles/orders.css'
import '@/styles/reviews.css'

/** The number comes from the address, so the title says nothing about whose order it is. */
export async function generateMetadata({
  params,
}: PageProps<'/pedido/[numero]'>): Promise<Metadata> {
  const number = parseOrderNumber((await params).numero)
  return { title: number === null ? 'Pedido' : `Pedido ${number}`, robots: { index: false } }
}

/** The order page. */
export default async function OrderRoute({ params }: PageProps<'/pedido/[numero]'>) {
  const number = parseOrderNumber((await params).numero)
  if (number === null) notFound()
  const user = await getCurrentUser()
  const order = await getOrderPage(user, number).catch((error) =>
    answerAccessError(error, `/pedido/${number}`),
  )
  // An order that still waits for the Pix, or that expired, is on the Pix page.
  const home = orderHref(number, order.status)
  if (home !== `/pedido/${number}`) redirect(home)
  const box = await getReviewBox(user, number)
  return (
    <OrderPage
      order={order}
      itemCard={<PurchaseItem item={order} />}
      review={box && <OrderReview order={number} box={box} now={order.now} />}
    />
  )
}
