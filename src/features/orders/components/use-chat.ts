'use client'
// The messages the server has, on an open page: asks for what is new every 4 seconds while the page is
// visible, and waits longer after each failure (../domain/chat-polling.ts). The rules that keep it from
// losing one are in ../domain/messages.ts.
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useState } from 'react'
import { CHAT_POLL_MS, chatPollDelay } from '../domain/chat-polling'
import { lastId, mergeMessages, type ChatMessage } from '../domain/messages'

/** A question without an answer is given up after this, and asked again. */
const TIMEOUT_MS = 15_000

/**
 * The messages of the order. `page` and `pageNow` are what the server drew the page with; a step of the
 * order that arrives in the chat draws the page again.
 */
export function useChat(order: number, page: ChatMessage[], pageNow: string) {
  const router = useRouter()
  const [polled, setPolled] = useState<ChatMessage[]>([])
  const [polledNow, setPolledNow] = useState(pageNow)

  /** One question; false when the server did not answer it (an error, or no answer at all). */
  const ask = useEffectEvent(async (signal: AbortSignal): Promise<boolean> => {
    const after = lastId(page, polled)
    const response = await fetch(`/api/orders/${order}/messages?after=${after}`, { signal })
    // The login ended, or the account lost the order: the server draws what it may still see.
    if (response.status === 401 || response.status === 403) {
      router.refresh()
      return true
    }
    if (!response.ok) return false
    const answer = (await response.json()) as { messages: ChatMessage[]; now: string }
    if (signal.aborted) return false
    setPolledNow(answer.now)
    if (answer.messages.length === 0) return true
    setPolled((before) => mergeMessages(before, answer.messages))
    if (answer.messages.some((message) => message.author === 'system')) router.refresh()
    return true
  })

  useEffect(() => {
    let stopped = document.hidden
    let timer: ReturnType<typeof setTimeout> | undefined
    let running: AbortController | undefined
    /** Failed questions in a row: each one doubles the wait, an answer brings it back to 4 s. */
    let failures = 0

    function stop() {
      stopped = true
      clearTimeout(timer)
      running?.abort()
    }
    async function run() {
      const own = (running = new AbortController())
      const tooLong = setTimeout(() => own.abort(), TIMEOUT_MS)
      // Without a connection there is nothing to say: the next question brings what was missed.
      const answered = await ask(own.signal).catch(() => false)
      clearTimeout(tooLong)
      failures = answered ? 0 : failures + 1
      // `own` is another one when the page was hidden and shown again meanwhile.
      if (!stopped && running === own) timer = setTimeout(run, chatPollDelay(failures))
    }
    function onVisibility() {
      stop()
      if (document.hidden) return
      stopped = false
      void run()
    }

    if (!stopped) timer = setTimeout(run, CHAT_POLL_MS)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      stop()
    }
  }, [])

  return {
    messages: mergeMessages(page, polled),
    /** The server's clock at the last answer. */
    now: polledNow > pageNow ? polledNow : pageNow,
  }
}
