import 'server-only'

import type { RateLimit } from '@/lib/rate-limit'

/** The photo of an item or kit, also one that is refused: opening it is the work. Per person. */
export const itemPhotoLimit: RateLimit = { name: 'item-photo', max: 60, windowSec: 600 }
