'use client'
// Where the chat is scrolled to: whoever is at the end follows the conversation, whoever scrolled up to
// read stays there.
import { useEffect, useLayoutEffect, useRef, type UIEvent } from 'react'
import { useAboveKeyboard } from '@/lib/ui/use-above-keyboard'

/** This close to the end is at the end. */
const NEAR_END = 40

/** Give `log` and `onScroll` to the list, and `form` to the form with the field under it. */
export function useChatScroll() {
  const log = useRef<HTMLDivElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const atEnd = useRef(true)

  // After every drawing: the last message may be new, or have grown its buttons.
  useLayoutEffect(() => {
    const box = log.current
    if (box && atEnd.current) box.scrollTop = box.scrollHeight
  })

  useEffect(() => {
    const box = log.current!
    const observer = new ResizeObserver(() => {
      if (atEnd.current) box.scrollTop = box.scrollHeight
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // With the last message on top.
  useAboveKeyboard(form)

  return {
    log,
    form,
    onScroll({ currentTarget: box }: UIEvent<HTMLDivElement>) {
      atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END
    },
    /** Goes to the end with the next drawing, wherever the person was. */
    followEnd() {
      atEnd.current = true
    },
  }
}
