'use client'
// The chat of the order (pd-chat of Pedido.dc.html). The artboard is the buyer's side; the seller and the
// owner get the same box with the buyer's name on it [proposal].
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react'
import { initialOf } from '@/features/auth/domain/account'
import { CHAT_PHOTO_TYPES } from '@/features/media/domain/chat-photos'
import { timeText } from '@/lib/dates'
import { CheckIcon, WarningIcon } from '@/lib/ui/icons'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import { chatDays, type ChatGroup, type ShownMessage } from '../domain/chat-view'
import { cleanCaption, cleanMessage, isGoodStep, MAX_MESSAGE_LENGTH } from '../domain/messages'
import { isWithinHours } from '../domain/order-page'
import type { OrderPage } from '../server/order-page'
import { ChatPhoto, PhotoViewer } from './ChatPhoto'
import { CloseIcon, LockIcon, PhotoIcon, SendIcon } from './icons'
import { useOutbox } from './outbox'
import { useChat } from './use-chat'
import { useChatScroll } from './use-chat-scroll'
import { usePhotoDraft, type PhotoDraft } from './use-photo-draft'

const STORE = 'Baú Estelar'

/**
 * What the phone or the computer offers to choose. An iPhone turns a photo of its own format into JPEG when
 * the list asks for it. The last one is no real type: with something that is not an image in the list,
 * Chrome on Android offers the camera too, and not only the gallery.
 */
const ACCEPT = [...CHAT_PHOTO_TYPES, 'android/allow-camera'].join(',')

/** What a photo is called, for who is reading [proposal]. */
const photoLabel = (mine: boolean, name: string) => (mine ? 'sua foto' : `foto de ${name}`)

/** The round mark with a letter; `online` adds the green dot. */
function Avatar({ name, big, online }: { name: string; big?: boolean; online?: boolean }) {
  return (
    <span className={big ? 'pd-av pd-av-l' : 'pd-av pd-av-s'} aria-hidden="true">
      {initialOf(name)}
      {online ? <i /> : null}
    </span>
  )
}

/** A line of the system: a step of the order. */
function Step({ step }: { step: ShownMessage }) {
  const good = isGoodStep(step.text)
  return (
    <p className={good ? 'pd-evt' : 'pd-evt is-plain'}>
      {good ? (
        <span className="pd-evt-i">
          <CheckIcon size={16} width={2.6} />
        </span>
      ) : null}
      <strong>{step.text}</strong>
      <span className="pd-time">{timeText(step.createdAt)}</span>
    </p>
  )
}

/**
 * Messages in a row of one person, with the name and the time once, under the last one. `near`: of the reader's
 * side, the buyer or the store. Who works in the store sees there also what a colleague wrote, with their name.
 */
function Messages({
  group,
  near,
  name,
  onOpen,
  onRetry,
  onDiscard,
}: {
  group: ChatGroup
  near: boolean
  name: string
  onOpen: (message: ShownMessage) => void
  onRetry: (key: string) => void
  onDiscard: (key: string) => void
}) {
  const last = group.messages.at(-1)!
  return (
    <div className={near ? 'pd-msg is-me' : 'pd-msg is-them'}>
      {near ? null : <Avatar name={name} />}
      <div>
        {group.messages.map((message) => (
          <div key={message.key} className={message.photo ? 'pd-bub has-photo' : 'pd-bub'}>
            {message.photo ? (
              <ChatPhoto
                photo={message.photo}
                label={photoLabel(group.mine, name)}
                onOpen={() => onOpen(message)}
              />
            ) : null}
            {message.text ? <p>{message.text}</p> : null}
          </div>
        ))}
        {last.state === 'failed' ? (
          <div className="pd-fail">
            <p role="alert">
              <WarningIcon />
              {last.problem}
            </p>
            <button type="button" onClick={() => onRetry(last.key)}>
              Tentar de novo
            </button>
            <button type="button" onClick={() => onDiscard(last.key)}>
              Descartar
            </button>
          </div>
        ) : (
          <p className="pd-meta">
            {group.mine ? 'Você' : name} ·{' '}
            {last.state === 'sending' ? 'Enviando…' : timeText(last.createdAt)}
          </p>
        )}
      </div>
    </div>
  )
}

/** The photo of the next message, until it is sent or removed [proposal]. */
function Draft({ photo, onRemove }: { photo: PhotoDraft; onRemove: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  // It pushes the field down, on a phone maybe out of the screen.
  useEffect(() => {
    // Nothing is returned: in newer browsers it answers a promise, which is no clean-up.
    void box.current!.parentElement!.scrollIntoView({ block: 'nearest' })
  }, [photo])
  return (
    <div className="pd-draft" ref={box}>
      <img src={photo.url} alt="Foto escolhida" width={64} height={64} />
      <p role="status">
        <strong>Foto pronta para enviar</strong>
        <span>Só quem está neste pedido vê.</span>
      </p>
      <button type="button" aria-label="Remover a foto" onClick={onRemove}>
        <CloseIcon />
      </button>
    </div>
  )
}

/** The chat; it keeps itself up to date while the page is open. */
export function OrderChat({ order }: { order: OrderPage }) {
  const { messages, now } = useChat(order.number, order.messages, order.now)
  const { outbox, send, retry, discard } = useOutbox(order.number, order.viewerId)
  const { log, form, onScroll, followEnd } = useChatScroll()
  const [draft, setDraft] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useTypedEarly(form)
  const photo = usePhotoDraft()
  const chooser = useRef<HTMLInputElement>(null)
  const attach = useRef<HTMLButtonElement>(null)
  const [opened, setOpened] = useState<{ message: ShownMessage; label: string } | null>(null)

  const isBuyer = order.viewer === 'buyer'
  const other = isBuyer ? order.sellerName : order.buyerName
  const open = order.chatHours === null || isWithinHours(now, order.chatHours)
  const names = { buyer: order.buyerName, seller: order.sellerName, owner: STORE, system: '' }
  const text = photo.draft ? cleanCaption(draft) : cleanMessage(draft)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (text === null) return
    followEnd()
    send(text, photo.take())
    setDraft('')
  }
  /** The button that was pressed is gone: the focus stays in the chat. */
  function act(action: (key: string) => void, key: string) {
    action(key)
    log.current?.focus({ preventScroll: true })
  }

  return (
    <section className="fl-card pd-chat" aria-labelledby="h-chat">
      <div className="pd-chat-hd">
        <Avatar name={other} big online={isBuyer && open} />
        <span className="pd-who">
          <strong id="h-chat">{other}</strong>
          <span>{isBuyer ? STORE : 'Comprador'}</span>
        </span>
        <span className="pd-tag">Chat do pedido</span>
      </div>
      <div
        className="pd-log"
        role="log"
        aria-live="polite"
        aria-label={`Conversa do pedido ${order.number}`}
        tabIndex={0}
        ref={log}
        onScroll={onScroll}
      >
        <p className="pd-safe">
          <LockIcon />
          <span>
            <strong>Nunca pedimos senha.</strong> Só o nick do personagem.
          </span>
        </p>
        <p className="pd-sub">Cada passo do pedido aparece no mesmo lugar da conversa.</p>
        {chatDays(messages, outbox, order.viewer, now).map((day) => (
          <Fragment key={day.label}>
            <p className="pd-day">
              <span>{day.label}</span>
            </p>
            {day.groups.map((group) =>
              group.author === 'system' ? (
                <Step key={group.messages[0]!.key} step={group.messages[0]!} />
              ) : (
                <Messages
                  key={group.messages[0]!.key}
                  group={group}
                  near={(group.author === 'buyer') === isBuyer}
                  name={names[group.author]}
                  onOpen={(message) =>
                    setOpened({ message, label: photoLabel(group.mine, names[group.author]) })
                  }
                  onRetry={(key) => act(retry, key)}
                  onDiscard={(key) => act(discard, key)}
                />
              ),
            )}
          </Fragment>
        ))}
      </div>
      {isBuyer && !open ? <p className="pd-off">{order.chatHours?.notice}</p> : null}
      <form className="pd-form" ref={form} onSubmit={onSubmit}>
        {photo.draft ? (
          <Draft
            photo={photo.draft}
            onRemove={() => {
              photo.remove()
              attach.current?.focus()
            }}
          />
        ) : null}
        {photo.problem ? (
          <p className="pd-refused" role="alert">
            <WarningIcon />
            {photo.problem}
          </p>
        ) : null}
        <input
          ref={chooser}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={({ currentTarget }) => {
            const file = currentTarget.files?.[0]
            if (file) void photo.attach(file)
            // The same file again is a choice again.
            currentTarget.value = ''
          }}
        />
        <button
          type="button"
          className="pd-attach"
          aria-label="Anexar foto"
          ref={attach}
          onClick={() => chooser.current?.click()}
        >
          <PhotoIcon />
        </button>
        <label className="pd-sr" htmlFor="pd-in">
          {isBuyer ? 'Mensagem para o vendedor' : 'Mensagem para o comprador'}
        </label>
        <input
          id="pd-in"
          ref={field}
          className="pd-in"
          type="text"
          placeholder={isBuyer ? 'Escreva para o vendedor' : 'Escreva para o comprador'}
          autoComplete="off"
          maxLength={MAX_MESSAGE_LENGTH}
          enterKeyHint="send"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          type="submit"
          className="pd-send"
          aria-label="Enviar mensagem"
          disabled={text === null}
          // The field keeps the focus, so the phone's keyboard stays open between two messages.
          onMouseDown={(event) => event.preventDefault()}
        >
          <SendIcon />
        </button>
      </form>
      {opened?.message.photo ? (
        <PhotoViewer
          photo={opened.message.photo}
          label={opened.label}
          when={timeText(opened.message.createdAt)}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </section>
  )
}
