import 'server-only'

// Tells the seller on Discord that an order was paid, and that the nick of a paid one was
// corrected. The only file that talks to the webhook.
import { imageUrl } from '@/features/media/server/images'
import { env } from '@/lib/env'
import { nickFixedNotice, type NickFixed } from '../domain/nick-fixed-notice'
import { paidNotice, type PaidOrder } from '../domain/paid-notice'

const TIMEOUT_MS = 5_000

/**
 * Sends a message to the seller's channel. It never throws and tries once: a failure only leaves a line in
 * the log, and the order is in the site all the same. Without `DISCORD_WEBHOOK_PEDIDOS` it does nothing.
 */
async function send(number: number, message: () => object, timeoutMs: number): Promise<void> {
  if (!env.orderWebhookUrl) return
  try {
    const answer = await fetch(env.orderWebhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message()),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    })
    await answer.body?.cancel()
    if (!answer.ok) logFailure(number, `Discord answered ${answer.status}`)
  } catch (error) {
    // Only the kind of error: a message could have the address, which is the secret.
    logFailure(number, error instanceof Error ? error.name : 'unknown error')
  }
}

/** Call it once, after the order is paid for everybody (src/features/orders/server/pay.ts). */
export function notifySeller(
  order: Omit<PaidOrder, 'picture'> & { itemImageKey: string | null },
  timeoutMs = TIMEOUT_MS,
): Promise<void> {
  const message = () => {
    const picture = order.itemImageKey && imageUrl(order.itemImageKey, 'thumb')
    return paidNotice({ ...order, picture }, env.siteUrl)
  }
  return send(order.number, message, timeoutMs)
}

/** Call it once for each correction, after everybody can see it (src/features/orders/server/manage.ts). */
export function notifyNickFixed(fixed: NickFixed): Promise<void> {
  return send(fixed.number, () => nickFixedNotice(fixed, env.siteUrl), TIMEOUT_MS)
}

const logFailure = (number: number, reason: string) =>
  console.error(`[notifications] the seller was not told about order ${number}: ${reason}`)
