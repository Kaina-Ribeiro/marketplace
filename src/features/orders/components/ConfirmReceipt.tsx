'use client'
// "Confirmar que recebi", while the order is in the game's mail.
import { useState, useTransition } from 'react'
import { CheckIcon, WarningIcon } from '@/lib/ui/icons'
import { confirmReceipt } from '../server/actions'

/** The box with the question and the button. After it, the server draws the order delivered. */
export function ConfirmReceipt({ order, nick }: { order: number; nick: string }) {
  const [pending, startTransition] = useTransition()
  const [failed, setFailed] = useState(false)

  function confirm() {
    if (pending) return
    setFailed(false)
    startTransition(async () => {
      try {
        await confirmReceipt(order)
      } catch (error) {
        // What fetch() throws when the connection drops. Anything else, the redirect included, goes on.
        if (!(error instanceof TypeError)) throw error
        setFailed(true)
      }
    })
  }

  return (
    <>
      <div className="pd-ok">
        <p>
          <strong>Já viu o item no correio do jogo?</strong>
          <span>Confirme só depois de abrir o correio do personagem {nick}.</span>
        </p>
        <button type="button" className="btn pd-btn" onClick={confirm} aria-disabled={pending}>
          <CheckIcon size={20} width={2.4} />
          Confirmar que recebi
        </button>
      </div>
      {failed ? (
        <p className="pd-err" role="alert">
          <WarningIcon />
          Não deu para enviar. Confira a internet e tente de novo.
        </p>
      ) : null}
    </>
  )
}
