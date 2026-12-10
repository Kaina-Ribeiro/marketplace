import 'server-only'

// How often one visitor (IP address) may try to log in. Phones on the same carrier can share an
// address, so the limits leave room for several people.
import type { RateLimit } from '@/lib/rate-limit'

/** Starting a Discord or Google login (each one writes a row in `verifications`). */
export const startLoginLimit: RateLimit = { name: 'login-start', max: 30, windowSec: 300 }

/** Coming back from Discord or Google. */
export const callbackLimit: RateLimit = { name: 'login-callback', max: 60, windowSec: 300 }

/** The demo login's password attempts. */
export const passwordLimit: RateLimit = { name: 'login-password', max: 20, windowSec: 300 }
