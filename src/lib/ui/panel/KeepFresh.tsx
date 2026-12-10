'use client'
// Keeps a page that stays open all day right: new orders come in and the time left goes down.
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const EVERY_MS = 60_000

/** The answers of the server this browser already showed. */
const shown = new Set<string>()

/**
 * Asks the server for the page again every minute, only while somebody sees it, and at once when the browser
 * brought back an old one (the back button). `now` is the clock of the server's answer.
 */
export function KeepFresh({ now }: { now: string }) {
  const router = useRouter()
  useEffect(() => {
    if (shown.has(now)) router.refresh()
    const seen = setTimeout(() => shown.add(now))
    return () => clearTimeout(seen)
  }, [now, router])
  useEffect(() => {
    let last = Date.now()
    function refresh() {
      if (document.hidden || Date.now() - last < EVERY_MS) return
      last = Date.now()
      router.refresh()
    }
    const timer = setInterval(refresh, EVERY_MS / 4)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [router])
  return null
}
