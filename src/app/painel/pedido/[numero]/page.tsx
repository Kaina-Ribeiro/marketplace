// One order in the panel, for its seller and the owner. For anybody else, and for a number that does not
// exist, the same 404. Opening it marks the chat as read: no link to it may ask for the page before a click.
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { rolesThat } from '@/features/auth/domain/access'
import { answerAccessError, getCurrentUser, titleFor } from '@/features/auth/server/session'
import { PanelOrderPage } from '@/features/orders/components/panel/PanelOrderPage'
import { orderHref } from '@/features/orders/domain/order-page'
import { parseOrderNumber } from '@/features/orders/domain/order-number'
import { panelOrderHref } from '@/features/orders/domain/panel'
import { getOrderPage } from '@/features/orders/server/order-page'
import { getPanelOrder } from '@/features/orders/server/panel'
import { ReviewSwitch } from '@/features/reviews/components/ReviewSwitch'
import { getOrderReview } from '@/features/reviews/server/reviews'
import { KeepFresh } from '@/lib/ui/panel/KeepFresh'

type Props = PageProps<'/painel/pedido/[numero]'>

/** The number comes from the address, so the title says nothing about whose order it is. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const number = parseOrderNumber((await params).numero)
  return titleFor(rolesThat.usePanel, number === null ? 'Pedido' : `Pedido ${number}`)
}

/** The order with its chat. */
export default async function PanelOrderRoute({ params }: Props) {
  const number = parseOrderNumber((await params).numero)
  if (number === null) notFound()
  const user = await getCurrentUser()
  const order = await getPanelOrder(user, number).catch((error) =>
    answerAccessError(error, panelOrderHref(number)),
  )
  // There is nothing to do here with an order nobody paid: its page is the Pix page.
  if (!order.paidAt) redirect(orderHref(number, order.status))
  const [chat, review] = await Promise.all([
    getOrderPage(user, number),
    order.support && order.status === 'delivered' ? getOrderReview(user, number) : null,
  ])
  return (
    <>
      <PanelOrderPage
        order={order}
        chat={chat}
        review={review && <ReviewSwitch order={number} kind={order.kind} review={review} />}
      />
      <KeepFresh now={chat.now} />
    </>
  )
}
