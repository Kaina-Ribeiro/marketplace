import 'server-only'

// How often one account may write a review. Not per address: phones on the same carrier share one.
import type { RateLimit } from '@/lib/rate-limit'

/** Writing or changing the review of any order. */
export const reviewLimit: RateLimit = { name: 'review', max: 15, windowSec: 600 }
