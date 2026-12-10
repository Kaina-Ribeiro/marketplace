'use client'
// The photo chosen for the next message: from the phone's gallery or camera, from a file, or pasted with
// Ctrl+V. What cannot be sent is said here, before it is; the server decides by the bytes all the same.
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { CHAT_PHOTO_MAX_BYTES, CHAT_PHOTO_TYPES } from '@/features/media/domain/chat-photos'

const WRONG_TYPE = 'Esse arquivo não dá para enviar. Mande uma foto em JPEG, PNG ou WebP.'
const TOO_BIG = `Essa foto é muito grande. O limite é ${CHAT_PHOTO_MAX_BYTES / 1024 / 1024} MB.`
const BROKEN = 'Essa foto não abriu. Escolha outra.'

/** A photo ready to send: its file, its address in this page and its pixels. */
export type PhotoDraft = { file: Blob; url: string; width: number; height: number }

/** The photo, or why it cannot be sent. */
async function open(file: Blob): Promise<PhotoDraft | string> {
  // Some phones do not say the type; then it is enough that the photo opens.
  if (file.type && !CHAT_PHOTO_TYPES.includes(file.type)) return WRONG_TYPE
  if (file.size > CHAT_PHOTO_MAX_BYTES) return TOO_BIG
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
    return { file, url, width: image.naturalWidth, height: image.naturalHeight }
  } catch {
    URL.revokeObjectURL(url)
    return BROKEN
  }
}

export function usePhotoDraft() {
  const [draft, setDraft] = useState<PhotoDraft | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  /** Counts what was chosen: only the last one becomes the draft. */
  const turn = useRef(0)

  async function attach(file: Blob) {
    const mine = (turn.current += 1)
    const opened = await open(file)
    const refused = typeof opened === 'string'
    if (mine !== turn.current) {
      if (!refused) URL.revokeObjectURL(opened.url)
      return
    }
    setProblem(refused ? opened : null)
    // A file that cannot go does not take the place of the photo that can.
    if (refused) return
    setDraft((before) => {
      if (before) URL.revokeObjectURL(before.url)
      return opened
    })
  }

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const files = event.clipboardData?.files
    // Text copied from a document may bring a picture of itself: it is pasted as text.
    if (!files?.length || event.clipboardData!.types.includes('text/plain')) return
    event.preventDefault()
    void attach(files[0]!)
  })
  // Wherever the focus is: a screenshot is pasted without clicking in the field first.
  useEffect(() => {
    const listener = (event: ClipboardEvent) => onPaste(event)
    document.addEventListener('paste', listener)
    return () => document.removeEventListener('paste', listener)
  }, [])

  function forget() {
    turn.current += 1
    setDraft(null)
    setProblem(null)
  }

  return {
    draft,
    problem,
    attach,
    /** Gives the draft up. */
    remove() {
      if (draft) URL.revokeObjectURL(draft.url)
      forget()
    },
    /** The draft, which is now of who takes it. */
    take(): PhotoDraft | null {
      forget()
      return draft
    },
  }
}
