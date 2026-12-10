// The bar with the button that saves a page of "Loja", at hand at the foot of the window; on the phone only the
// button floats, and its note is part of the page (panel-save.css). Why it did not work takes the note's place.
import { useRef, type ReactNode, type Ref } from 'react'
import { SendProblem } from './SendProblem'
import { useToastPlace } from './Toast'

/** `note` is what the button does; `noteRef` takes the focus when there is nothing left to press. */
export function StoreSaveBar({
  note,
  noteRef,
  problem,
  children,
}: {
  note: string
  noteRef?: Ref<HTMLParagraphElement>
  problem: string | null
  children: ReactNode
}) {
  const bar = useRef<HTMLDivElement>(null)
  useToastPlace('bar', bar)
  return (
    <div ref={bar} className="pn-save is-free">
      <p className="pn-hint" ref={noteRef} tabIndex={noteRef ? -1 : undefined}>
        {note}
      </p>
      <div className="pn-dock">
        <SendProblem problem={problem} />
        {children}
      </div>
    </div>
  )
}
