'use client'
// What the item and kit forms have in common: the way back, the shop window with the photo, the name, the quality
// and the bar that saves.
import Link from 'next/link'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { IMAGE_TYPES } from '@/features/media/domain/images'
import { PanelIcon } from '@/lib/ui/panel/PanelIcon'
import { SendProblem } from '@/lib/ui/panel/SendProblem'
import { useToastPlace } from '@/lib/ui/panel/Toast'
import { Slot } from '@/lib/ui/Slot'
import { qualityClass, qualityLabel, type Quality } from '../../domain/card'
import type { CatalogCard } from '../../server/cards'
import { ItemCardFace } from '../ItemCard'
import { StoreSwitch } from './fields'
import type { useItemPhoto } from './use-item-photo'

const QUALITIES: readonly Quality[] = ['common', 'rare', 'excellent', 'epic']

/** What ties a field to its sentence. */
export const invalid = (id: string, error: string | undefined) => ({
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${id}-erro` : undefined,
})

/** The same for a button that opens the choice, which ARIA never calls invalid. */
export const wrong = (id: string, error: string | undefined) => ({
  'data-wrong': error ? '' : undefined,
  'aria-describedby': error ? `${id}-erro` : undefined,
})

/** The sentence under a field. */
export function FieldError({ id, error }: { id: string; error: string | undefined }) {
  return error ? (
    <p className="co-err" id={`${id}-erro`}>
      {error}
    </p>
  ) : null
}

/** "Itens", the way back, and the title. */
export function FormTop({ title }: { title: string }) {
  return (
    <>
      <Link href="/painel/itens" className="pn-back">
        <PanelIcon name="back" size={18} width={2.2} />
        Itens
      </Link>
      <h1 className="pn-h1">{title}</h1>
    </>
  )
}

/** A card as the shop draws it, with nothing to click. */
export type ShownCard = Omit<CatalogCard, 'id' | 'slug'>
const Card = ({ card }: { card: ShownCard }) => (
  <div className={`icard vr ${qualityClass(card.quality)}`}>
    <ItemCardFace card={card} />
  </div>
)

/**
 * The card on the shelf of the shop, between two others, and the photo under it. On the phone the photo comes
 * first and the shelf last (panel-items.css), so the photo has a small picture of its own there.
 */
export function ShopWindow({
  card,
  neighbours,
  photo,
  help,
  error,
  onPhoto,
}: {
  card: ShownCard
  neighbours: CatalogCard[]
  photo: ReturnType<typeof useItemPhoto>
  help: string
  error: string | undefined
  onPhoto: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const [before, after] = neighbours
  const beside = (near: CatalogCard | undefined) =>
    near ? (
      <div className="pn-near" aria-hidden="true">
        <Card card={near} />
      </div>
    ) : null
  const problem = photo.problem ?? error
  return (
    <aside className="pn-show" aria-label="Foto e como fica na loja">
      <div className="pn-window">
        <h2>Como fica na loja</h2>
        <div className="pn-shelf">
          {beside(before)}
          <div className="pn-mine">
            <Card card={card} />
          </div>
          {beside(after)}
        </div>
      </div>
      <div className="pn-photo">
        <span className="pn-mini">
          <Slot
            size={`pn-thumb ${qualityClass(card.quality)}`}
            tone="br"
            src={photo.image?.thumb}
          />
        </span>
        <div>
          <button
            type="button"
            className="pn-lbtn"
            aria-busy={photo.sending}
            {...wrong(id, problem)}
            onClick={() => input.current!.click()}
          >
            <PanelIcon name="photo" size={19} />
            {photo.sending ? 'Enviando a foto' : photo.image ? 'Trocar a foto' : 'Escolher a foto'}
          </button>
          <input
            ref={input}
            type="file"
            hidden
            accept={IMAGE_TYPES.join(',')}
            aria-label="Foto"
            onChange={(event) => {
              const file = event.target.files?.[0]
              // The same file again is also a choice.
              event.target.value = ''
              if (!file) return
              onPhoto()
              void photo.choose(file)
            }}
          />
          <small>{help}</small>
          <div role="status">
            <FieldError id={id} error={problem} />
          </div>
        </div>
      </div>
    </aside>
  )
}

/** The name, in the colour of the quality. It grows with its lines, and never has a line break of its own. */
export function NameField({
  label,
  value,
  quality,
  error,
  onChange,
}: {
  label: string
  value: string
  quality: Quality
  error: string | undefined
  onChange: (name: string) => void
}) {
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  // For browsers without `field-sizing` (panel-fields.css).
  useLayoutEffect(() => {
    if (CSS.supports('field-sizing', 'content')) return
    const area = box.current!
    const fit = () => {
      area.style.height = 'auto'
      area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [value])
  return (
    <div className="pn-f">
      <label htmlFor={id}>{label}</label>
      <textarea
        ref={box}
        className={`pn-name ${qualityClass(quality)}`}
        id={id}
        rows={1}
        enterKeyHint="done"
        autoComplete="off"
        value={value}
        {...invalid(id, error)}
        onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault()
        }}
      />
      <FieldError id={id} error={error} />
    </div>
  )
}

/** "Comum", "Raro", "Excelente" or "Épico". */
export function QualityField({
  value,
  onChange,
}: {
  value: Quality
  onChange: (quality: Quality) => void
}) {
  const name = useId()
  return (
    <fieldset className="pn-f">
      <legend className="l">Qualidade</legend>
      <div className="pn-qs">
        {QUALITIES.map((quality) => (
          <label key={quality} className={`pn-q ${qualityClass(quality)}`}>
            <input
              type="radio"
              name={name}
              checked={quality === value}
              onChange={() => onChange(quality)}
            />
            <i />
            {qualityLabel(quality)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** "Na loja", "Cancelar" and "Salvar", always at hand at the foot of the window. */
export function SaveBar({
  active,
  onActive,
  disabled,
  pending,
  problem,
  children,
}: {
  active: boolean
  onActive: (active: boolean) => void
  /** The photo is still on its way. */
  disabled: boolean
  pending: boolean
  problem: string | null
  children: ReactNode
}) {
  const bar = useRef<HTMLDivElement>(null)
  useToastPlace('bar', bar)
  return (
    <div ref={bar} className="pn-save">
      <StoreSwitch shown={active} onChange={onActive} />
      <Link className="pn-btn2" href="/painel/itens">
        Cancelar
      </Link>
      <button type="submit" className="pn-lbtn is-lg" disabled={disabled} aria-disabled={pending}>
        {children}
      </button>
      <SendProblem problem={problem} />
    </div>
  )
}
