'use client'
// The time left to pay, second by second. It counts from the seconds the server gave, not from an hour,
// so a phone with the wrong clock shows the right time.
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { clockText, msToNextSecond } from '../domain/countdown'

/**
 * When this browser first got each answer of the server ("1187:900"). The back button brings the page
 * back with the same `seconds`, and the countdown must not start over.
 */
const firstSeen = new Map<string, number>()

/** Counts down from `seconds` and then draws the page again: the server says the time is over. */
export function Countdown({ order, seconds }: { order: number; seconds: number }) {
  const router = useRouter()
  const [left, setLeft] = useState(seconds)

  useEffect(() => {
    const answer = `${order}:${seconds}`
    const startedAt = firstSeen.get(answer) ?? Date.now()
    firstSeen.set(answer, startedAt)
    let timer: ReturnType<typeof setTimeout> | undefined
    // Wakes once a second, when the text changes (audit 2026-12-09, C03); the time comes from the clock,
    // so a late wake never drifts.
    function tick() {
      const elapsed = Date.now() - startedAt
      const now = seconds - Math.floor(elapsed / 1000)
      setLeft(now)
      if (now <= 0) return router.refresh()
      timer = setTimeout(tick, msToNextSecond(elapsed))
    }
    timer = setTimeout(tick, msToNextSecond(Date.now() - startedAt))
    return () => clearTimeout(timer)
  }, [order, seconds, router])

  return <strong className="px-time">{clockText(left)}</strong>
}
