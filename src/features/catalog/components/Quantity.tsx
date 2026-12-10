'use client'
// The quantity of the item and kit pages, shared by the buy box and the phone's fixed bar: from 1
// to the units left, with the total of both following it (script of Item.dc.html).
import Link from 'next/link'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { checkoutHref } from '@/features/orders/domain/checkout'
import { formatBRL } from '@/lib/money'
import { Price } from '@/lib/ui/Price'
import { QuantityStepper } from '@/lib/ui/QuantityStepper'

type QuantityState = {
  quantity: number
  max: number
  unitCents: number
  choose: (quantity: number) => void
}

const QuantityContext = createContext<QuantityState | null>(null)

/** Holds the chosen quantity for everything inside it; `max` is the units left. */
export function QuantityProvider({
  unitCents,
  max,
  children,
}: {
  unitCents: number
  max: number
  children: ReactNode
}) {
  const [chosen, setChosen] = useState(1)
  // The stock can drop between two visits to the page without a reload.
  const quantity = Math.max(1, Math.min(chosen, max))
  const value = useMemo(
    () => ({
      quantity,
      max,
      unitCents,
      choose: setChosen,
    }),
    [quantity, max, unitCents],
  )
  return <QuantityContext.Provider value={value}>{children}</QuantityContext.Provider>
}

function useQuantity(): QuantityState {
  const state = useContext(QuantityContext)
  if (!state) throw new Error('useQuantity needs QuantityProvider')
  return state
}

/** The − and + buttons with the number between them. */
export function QuantityButtons({ labelId }: { labelId: string }) {
  const { quantity, max, choose } = useQuantity()
  return <QuantityStepper quantity={quantity} max={max} onChange={choose} labelId={labelId} />
}

/** The buy button: the checkout of this item, with the quantity chosen. */
export function BuyLink({
  slug,
  className,
  children,
}: {
  slug: string
  className: string
  children: ReactNode
}) {
  const { quantity } = useQuantity()
  // No prefetch: for a visitor the checkout is a redirect to the login.
  return (
    <Link href={checkoutHref(slug, quantity)} prefetch={false} className={className}>
      {children}
    </Link>
  )
}

/** Price × quantity. */
export function TotalPrice() {
  const { quantity, unitCents } = useQuantity()
  return <Price cents={unitCents * quantity} />
}

/** "Economiza R$ 20,01" of the phone's bar, for the quantity chosen. */
export function TotalSaving({ cents }: { cents: number }) {
  const { quantity } = useQuantity()
  return <span className="kt-beco">Economiza {formatBRL(cents * quantity)}</span>
}
