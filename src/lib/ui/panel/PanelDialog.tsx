'use client'
// The question of the panel, over the page: the browser keeps the focus inside and gives it back, and Esc
// closes it. Draw it only while it is open. The focus starts on its first control, or on the one with
// `data-first`: never on a button that cannot be taken back.
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** `children` is what is under the title, with its buttons in a `pn-acts`. */
export function PanelDialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const titleId = useId()
  const box = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-first]')?.focus()
    // Closed, and not only taken away: that is what gives the focus back.
    return () => dialog.close()
  }, [])
  // At the end of the panel: the styles of the part that asks stay out of the question.
  return createPortal(
    <dialog
      className="pn-dlg"
      ref={box}
      aria-labelledby={titleId}
      onClose={() => {
        // React draws every effect twice in development, and there the dialog is open again by now.
        if (!box.current?.open) onClose()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>,
    document.querySelector('.pn')!,
  )
}
