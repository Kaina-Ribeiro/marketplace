// How often an open order page asks the server for new messages, and how it backs off when
// the server or the connection fails (audit 2026-12-09, C03): a site that is down is not asked every 4 s.

/** The wait after an answer. */
export const CHAT_POLL_MS = 4_000

/** The longest wait between two questions while it keeps failing. */
const MAX_POLL_MS = 60_000

/** The wait before the next question, after `failures` failed questions in a row (0 after an answer). */
export function chatPollDelay(failures: number): number {
  return Math.min(CHAT_POLL_MS * 2 ** failures, MAX_POLL_MS)
}
