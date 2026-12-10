import 'server-only'

// How often one account may ask for an order or write in a chat. Not per address: phones on the same carrier share one.
import type { RateLimit } from '@/lib/rate-limit'

/** "Pagar com Pix" with the form filled in. */
export const placeOrderLimit: RateLimit = { name: 'place-order', max: 15, windowSec: 600 }

/** A message in the chat of any order. */
export const orderMessageLimit: RateLimit = { name: 'order-message', max: 20, windowSec: 60 }

/** A photo in the chat of any order, also one that is refused: opening it is the work. */
export const orderPhotoLimit: RateLimit = { name: 'order-photo', max: 20, windowSec: 600 }
