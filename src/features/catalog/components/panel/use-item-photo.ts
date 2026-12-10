'use client'
// The photo of an item, sent as soon as it is chosen: the form then carries only its key, and what is wrong with
// the file is said before anything is saved. The sentences are the ones of the photos of the order chat.
import { useRef, useState } from 'react'
import { IMAGE_MAX_BYTES } from '@/features/media/domain/images'
import { OFFLINE } from '@/lib/ui/panel/use-send'
import type { CatalogImage } from '../../server/cards'

const WRONG_TYPE = 'Esse arquivo não dá para enviar. Mande uma foto em JPEG, PNG ou WebP.'
const TOO_BIG = `Essa foto é muito grande. O limite é ${IMAGE_MAX_BYTES / 1024 / 1024} MB.`
const BROKEN = 'Essa foto não abriu. Escolha outra.'
const TOO_MANY = 'Muitas fotos seguidas. Espere alguns minutos e tente de novo.'

/** What each refusal of POST /api/items/photos says. */
const REFUSED: Record<number, string> = {
  413: TOO_BIG,
  415: WRONG_TYPE,
  422: BROKEN,
  429: TOO_MANY,
}

type Sent = { key: string } & CatalogImage

async function upload(file: File): Promise<Sent | string> {
  if (file.size > IMAGE_MAX_BYTES) return TOO_BIG
  try {
    const answer = await fetch('/api/items/photos', { method: 'POST', body: file })
    if (answer.ok) return (await answer.json()) as Sent
    // The login ended: the page answers with it.
    if (answer.status === 401 || answer.status === 403) location.reload()
    return REFUSED[answer.status] ?? OFFLINE
  } catch {
    return OFFLINE
  }
}

/** The photo on the form: the one the item has, until another one arrives at the server. */
export function useItemPhoto(saved: CatalogImage | null) {
  const [sent, setSent] = useState<Sent | null>(null)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const turn = useRef(0)

  return {
    image: sent ?? saved,
    /** The key of the new photo; '' keeps the one the item has. */
    key: sent?.key ?? '',
    sending,
    problem,
    async choose(file: File) {
      const mine = (turn.current += 1)
      setSending(true)
      setProblem(null)
      const answer = await upload(file)
      // Another one was chosen meanwhile.
      if (mine !== turn.current) return
      setSending(false)
      if (typeof answer === 'string') setProblem(answer)
      else setSent(answer)
    },
  }
}
