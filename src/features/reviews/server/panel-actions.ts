'use server'

// The owner's switch on a review, in the panel. A server action is a public endpoint: what arrives is checked
// here and who may ask in ./reviews.ts, and Next.js refuses a request of another site.
import 'server-only'

import { refresh } from 'next/cache'
import { z } from 'zod'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { setReviewVisible } from './reviews'

/** Takes the review of this order off the item's page, or puts it back. False: there is no review. */
export async function showReview(order: number, visible: boolean): Promise<boolean> {
  const number = z.int32().positive().parse(order)
  const shown = z.boolean().parse(visible)
  const changed = await setReviewVisible(await getCurrentUser(), number, shown).catch((error) =>
    answerAccessError(error, '/painel'),
  )
  refresh()
  return changed
}
