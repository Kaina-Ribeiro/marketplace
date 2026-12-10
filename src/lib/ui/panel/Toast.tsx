'use client'
// The message of the panel: what was just done, at the bottom of the computer's screen and under the phone's
// header, where it never covers a button of the order. There is one, for every screen of the panel. A screen
// whose controls are there says where it goes instead (useToastPlace).
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

/** A message; with `undo` it has the button "Desfazer". `short` is for the thin one beside an open sheet. */
export type ToastMessage = { text: string; short?: string; undo?: () => void }

/**
 * Where the message stands: in the middle of `over` (a box with room at the bottom), over the save `bar`, or,
 * with a `sheet` of the phone open, above it. With no room there it is beside its "×", as thin as it.
 */
export type ToastPlace = 'over' | 'bar' | 'sheet'
type Anchor = { place: ToastPlace; box: HTMLElement }

const ToastContext = createContext<(message: ToastMessage | null) => void>(() => {})
const AnchorContext = createContext<(anchor: Anchor | null) => void>(() => {})

/** Shows a message, in the place of the one before; null takes it away. */
export const useToast = () => useContext(ToastContext)

/** Says where the message goes while this screen is open; null leaves it in its usual place. */
export function useToastPlace(place: ToastPlace | null, box: RefObject<HTMLElement | null>) {
  const setAnchor = useContext(AnchorContext)
  useLayoutEffect(() => {
    if (!place) return
    setAnchor({ place, box: box.current! })
    return () => setAnchor(null)
  }, [place, box, setAnchor])
}

/** Long enough to read, and longer when there is something to press. */
const READ_MS = 5_000
const UNDO_MS = 8_000

/** The place of the message over a box of the screen (the panel prototype, place()). */
function placeOver(toast: HTMLElement, { place, box }: Anchor) {
  const { style } = toast
  // Not the sheet's rect: it moves while the sheet comes up.
  const sheet = place === 'sheet'
  const width = box.offsetWidth
  const left = sheet
    ? (document.documentElement.clientWidth - width) / 2
    : box.getBoundingClientRect().left
  // Where the phone's header has room under it, it stays there (panel.css).
  if (!sheet && matchMedia('(max-width: 699px)').matches) return
  style.left = `${left + width / 2}px`
  if (place === 'over') style.maxWidth = `${width - 24}px`
  if (place === 'bar') style.bottom = '100px'
  if (!sheet) return
  const top = box.offsetTop
  style.bottom = 'auto'
  style.maxWidth = `${width - 24}px`
  style.top = `${top - toast.offsetHeight - 10}px`
  if (top - toast.offsetHeight >= 18) return
  style.maxWidth = `${width - 88}px`
  style.left = `${left + 16 + toast.offsetWidth / 2}px`
  style.top = `${top + 16}px`
}

/** Goes around the panel (its layout), so a message outlives the screen that sent it. */
export function ToastProvider({ children }: { children: ReactNode }) {
  // The text stays while the message fades out.
  const [message, setMessage] = useState<ToastMessage>({ text: '' })
  const [shown, setShown] = useState(false)
  // It waits while the mouse or the focus is on it.
  const [held, setHeld] = useState(false)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const toast = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!shown || held) return
    const timer = setTimeout(() => setShown(false), message.undo ? UNDO_MS : READ_MS)
    return () => clearTimeout(timer)
  }, [message, shown, held])

  useLayoutEffect(() => {
    // While it fades out it stays where it is.
    if (!shown) return
    const element = toast.current!
    const put = () => {
      for (const side of ['left', 'top', 'bottom', 'max-width']) element.style.removeProperty(side)
      if (anchor) placeOver(element, anchor)
    }
    put()
    if (!anchor) return
    // The box and the message change size, and the screen too, when the phone is turned or its keyboard opens.
    const sizes = new ResizeObserver(put)
    sizes.observe(anchor.box)
    // After PhoneKeyboard said the size of what is left.
    const soon = () => requestAnimationFrame(put)
    addEventListener('resize', soon)
    visualViewport?.addEventListener('resize', soon)
    return () => {
      sizes.disconnect()
      removeEventListener('resize', soon)
      visualViewport?.removeEventListener('resize', soon)
    }
  }, [message, shown, anchor])

  function show(next: ToastMessage | null) {
    if (next) setMessage(next)
    setHeld(false)
    setShown(next !== null)
  }
  const { text, short, undo } = message
  const onSheet = anchor?.place === 'sheet'
  return (
    <ToastContext value={show}>
      <AnchorContext value={setAnchor}>
        {children}
        <div
          ref={toast}
          className={`pn-toast${shown ? ' on' : ''}${onSheet ? ' is-paper' : ''}`}
          role="status"
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <span>{(onSheet && short) || text}</span>
          {undo ? (
            <button
              type="button"
              onClick={() => {
                setShown(false)
                undo()
              }}
            >
              Desfazer
            </button>
          ) : null}
        </div>
      </AnchorContext>
    </ToastContext>
  )
}
