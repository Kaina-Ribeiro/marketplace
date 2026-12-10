// The pause after Pix nobody paid: two left to expire within PAUSE_HOURS stop the
// account's new orders until the older of them is PAUSE_HOURS old. createOrder applies it; the checkout
// writes the sentence.
import { demoBuyer } from '@/features/demo/domain/demo-data'
import { isSameDay, timeText } from '@/lib/dates'

/** Pix left to expire, within PAUSE_HOURS, that stop new orders. */
export const EXPIRED_PIX_LIMIT = 2

/** How long a Pix left to expire counts. */
export const PAUSE_HOURS = 24

/**
 * Whether Pix left to expire pause this account. Not the demo buyer in demo mode: until the Pix exists
 * (task 3.4) nobody can pay one there, so every test purchase expires.
 */
export function pausedByExpiredPix(email: string, demoMode: boolean): boolean {
  return !(demoMode && email === demoBuyer.email)
}

/** The sentence over the button. `until` is at most PAUSE_HOURS away, so it is today or tomorrow. */
export function pauseText(until: Date, now: Date): string {
  const day = isSameDay(until, now) ? 'hoje' : 'amanhã'
  return `Dois Pix seus venceram sem pagamento nas últimas ${PAUSE_HOURS} horas. Você pode pedir de novo ${day} às ${timeText(until)}.`
}
