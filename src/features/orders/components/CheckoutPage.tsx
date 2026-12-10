// The checkout (task 3.3): Checkout.dc.html from 600 px, CheckoutCelular.dc.html below.
import type { ComponentProps } from 'react'
import { PurchaseSteps } from '@/lib/ui/PurchaseSteps'
import { CheckoutForm } from './CheckoutForm'

/** The whole page; `itemCard` is the item as the summary shows it. */
export function CheckoutPage(props: ComponentProps<typeof CheckoutForm>) {
  return (
    <div className="fl-main">
      <div className="fl-band" aria-hidden="true" />
      <div className="it-wrap">
        <PurchaseSteps now={2} />
        <h1 className="fl-h1">Finalizar compra</h1>
        <p className="fl-lead">Confira o pedido e diga em qual personagem o item vai chegar.</p>
        <CheckoutForm {...props} />
      </div>
    </div>
  )
}
