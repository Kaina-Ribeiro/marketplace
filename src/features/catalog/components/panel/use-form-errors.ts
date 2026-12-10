'use client'
// The sentences under the fields of the item and kit forms. They appear on "Salvar", and each one leaves as soon as
// its field is right.
import { useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'

type Errors = Partial<Record<string, string>>

/** `now` is what is wrong with the form as it is (checkItemForm, checkKitForm); `box` has its fields. */
export function useFormErrors<Found extends Errors>(
  now: Found,
  box: RefObject<HTMLElement | null>,
) {
  /** What was wrong when it was saved: only these fields show a sentence. */
  const [found, setFound] = useState<Errors>({})
  /** The ones only the server knows; each one lasts until its field changes. */
  const [fromServer, setFromServer] = useState<Errors>({})

  const shown: Errors = { ...fromServer }
  for (const field of Object.keys(found)) if (now[field]) shown[field] = now[field]

  return {
    errors: shown as Found,
    /** Shows them and goes to the first field that has one, in the middle of the screen. */
    show(errors: Found, from: 'form' | 'server') {
      flushSync(() => {
        setFound(from === 'form' ? errors : {})
        setFromServer(from === 'server' ? errors : {})
      })
      const first = box.current!.querySelector<HTMLElement>('[aria-invalid="true"], [data-wrong]')
      first?.focus({ preventScroll: true })
      first?.scrollIntoView({ block: 'center' })
    },
    /** This field was changed. */
    touch(field: keyof Found & string) {
      if (fromServer[field]) setFromServer({ ...fromServer, [field]: undefined })
    },
    clear() {
      setFound({})
      setFromServer({})
    },
  }
}
