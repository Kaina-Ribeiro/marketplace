'use client'
// A photo of the chat: small in the conversation, and large over the page when it is opened [proposal: no
// artboard has photos].
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { photoRoom, type ShownPhoto } from '../domain/chat-view'
import { CloseIcon } from './icons'

/** Its room is known before it loads, so the conversation does not move when it does. */
export function ChatPhoto({
  photo,
  label,
  onOpen,
}: {
  photo: ShownPhoto
  label: string
  onOpen: () => void
}) {
  const { width, height } = photoRoom(photo)
  return (
    <button
      type="button"
      className="pd-photo"
      style={{ width, aspectRatio: `${width} / ${height}` }}
      aria-label={`Abrir ${label}`}
      disabled={!photo.full}
      onClick={onOpen}
    >
      {photo.thumb ? (
        // The button says what it is.
        <img src={photo.thumb} alt="" width={width} height={height} loading="lazy" />
      ) : null}
    </button>
  )
}

/** The height the name and the margins take from the photo; the same as in `.pd-view-room button`. */
const AROUND = 76

/** The photo large, until it is closed: by the button, with Esc or by a click outside it. */
export function PhotoViewer({
  photo,
  label,
  when,
  onClose,
}: {
  photo: ShownPhoto
  label: string
  when: string
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const room = useRef<HTMLDivElement>(null)
  /** In its own size, to read what is small; otherwise whole on the screen. */
  const [real, setReal] = useState(false)
  const [failed, setFailed] = useState(false)
  const [fits] = useState(
    () => photo.width <= window.innerWidth && photo.height <= window.innerHeight - AROUND,
  )

  // The browser keeps the focus inside, closes it with Esc and gives the focus back to the photo.
  useEffect(() => {
    dialog.current!.showModal()
  }, [])

  /** What was clicked stays where it was looked at. */
  function toggle({ nativeEvent, currentTarget, detail }: MouseEvent<HTMLButtonElement>) {
    const byPointer = detail > 0
    const x = byPointer ? nativeEvent.offsetX / currentTarget.clientWidth : 0.5
    const y = byPointer ? nativeEvent.offsetY / currentTarget.clientHeight : 0.5
    flushSync(() => setReal(!real))
    const box = room.current!
    box.scrollTo(
      x * box.scrollWidth - box.clientWidth / 2,
      y * box.scrollHeight - box.clientHeight / 2,
    )
  }

  const image = (
    <img
      src={photo.full!}
      alt={label}
      width={photo.width}
      height={photo.height}
      // The small one, already here, until the large one arrives.
      style={{ backgroundImage: `url("${photo.thumb}")` }}
      onError={() => setFailed(true)}
    />
  )
  const size = { '--w': `${photo.width}px`, '--ratio': photo.width / photo.height } as CSSProperties

  return (
    <dialog
      className="pd-view"
      ref={dialog}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === room.current) dialog.current!.close()
      }}
    >
      <div className="pd-view-hd">
        <p>
          <strong>{label}</strong> · {when}
        </p>
        <button type="button" aria-label="Fechar" onClick={() => dialog.current!.close()}>
          <CloseIcon />
        </button>
      </div>
      <div className="pd-view-room" ref={room}>
        {failed ? (
          <p role="alert">Não deu para abrir a foto. Confira a internet e tente de novo.</p>
        ) : fits ? (
          <div className="pd-view-ph" style={size}>
            {image}
          </div>
        ) : (
          <button
            type="button"
            className={real ? 'pd-view-ph is-real' : 'pd-view-ph'}
            style={size}
            aria-label={real ? 'Ver a foto inteira' : 'Ver a foto no tamanho real'}
            onClick={toggle}
          >
            {image}
          </button>
        )}
      </div>
    </dialog>
  )
}
