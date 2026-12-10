/** The time left as "14:59"; below zero it stays "00:00". */
export function clockText(seconds: number): string {
  const left = Math.max(0, seconds)
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(Math.floor(left / 60))}:${two(left % 60)}`
}

/**
 * How long until the time left drops one more second, `elapsedMs` after the count began: the countdown
 * wakes once a second, just when the text changes (audit 2026-12-09, C03).
 */
export function msToNextSecond(elapsedMs: number): number {
  return 1000 - (elapsedMs % 1000)
}
