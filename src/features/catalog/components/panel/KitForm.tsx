'use client'
// "Novo kit" and "Editar o kit": the pieces, each one an item of the store, and the price against theirs
// (the panel prototype). A kit has no stock of its own: its pieces say how many there are.
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, type FormEvent } from 'react'
import { oneLine } from '@/lib/form-fields'
import { brlInput, formatBRL, parseBRL } from '@/lib/money'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { Slot } from '@/lib/ui/Slot'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import { pieceRoleLabel, type PieceRole, type Quality } from '../../domain/card'
import { checkKitForm, KIT_CATEGORY, PIECE_ROLES } from '../../domain/item-form'
import { pieceLeft } from '../../domain/panel-items'
import { pieceWell } from '../../domain/piece-picture'
import { submitKit } from '../../server/panel-actions'
import type { PanelItemPage, PieceItem, Shelf } from '../../server/panel-items'
import { MoneyField } from './fields'
import {
  FieldError,
  FormTop,
  invalid,
  NameField,
  QualityField,
  SaveBar,
  ShopWindow,
  wrong,
} from './form-parts'
import { PiecePicker, type PieceOption } from './PiecePicker'
import { useFormErrors } from './use-form-errors'
import { useItemPhoto } from './use-item-photo'

type Pieces = Partial<Record<PieceRole, PieceItem>>

/** `kit` is null for a new one; `sellers` has the name of who sells each piece. */
export function KitForm({
  kit,
  options,
  sellers,
  shelf,
}: {
  kit: PanelItemPage | null
  options: PieceOption[]
  sellers: { id: number; name: string }[]
  shelf: Shelf
}) {
  const id = useId()
  const router = useRouter()
  const toast = useToast()
  const box = useRef<HTMLDivElement>(null)
  useTypedEarly(box)
  const { pending, problem, send } = useSend()
  const photo = useItemPhoto(kit?.image ?? null)
  const [name, setName] = useState(kit?.name ?? '')
  const [quality, setQuality] = useState<Quality>(kit?.quality ?? 'common')
  const [price, setPrice] = useState(brlInput(kit?.priceCents ?? 0))
  const [active, setActive] = useState(kit?.active ?? true)
  const [pieces, setPieces] = useState<Pieces>(() =>
    Object.fromEntries((kit?.pieces ?? []).map((piece) => [piece.role, piece])),
  )
  const [choosing, setChoosing] = useState<PieceRole | null>(null)
  const [leaving, setLeaving] = useState(false)

  const idOf = (role: PieceRole) => String(pieces[role]?.id ?? '')
  const checked = checkKitForm({
    name,
    quality,
    price,
    pieces: { outfit: idOf('outfit'), hat: idOf('hat'), weapon: idOf('weapon') },
  })
  const { errors, show, touch, clear } = useFormErrors(
    'errors' in checked ? checked.errors : {},
    box,
  )

  const roles = PIECE_ROLES.filter((role) => pieces[role])
  const chosen = roles.map((role) => pieces[role]!)
  const separate = chosen.reduce((sum, piece) => sum + piece.priceCents, 0)
  const cents = parseBRL(price) ?? 0

  /** What can go in this place: not what is in another one, and of the seller of the other pieces. */
  function optionsFor(role: PieceRole) {
    const others = roles.filter((each) => each !== role).map((each) => pieces[each]!.id)
    const sellerId = kit?.sellerId ?? options.find((option) => others.includes(option.id))?.sellerId
    return options.filter(
      (option) =>
        !others.includes(option.id) && (sellerId === undefined || option.sellerId === sellerId),
    )
  }
  const sellerId = options.find((option) => option.id === chosen[0]?.id)?.sellerId
  const sellerName =
    kit?.sellerName ?? (sellers.find((each) => each.id === sellerId) ?? sellers[0])?.name ?? ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || leaving || photo.sending) return
    if ('errors' in checked) return show(checked.errors, 'form')
    const data = new FormData()
    data.set('id', kit ? String(kit.id) : '')
    data.set('nome', name)
    data.set('qualidade', quality)
    data.set('preco', price)
    data.set('roupa', idOf('outfit'))
    data.set('chapeu', idOf('hat'))
    data.set('arma', idOf('weapon'))
    data.set('foto', photo.key)
    if (active) data.set('naLoja', '1')
    send(
      () => submitKit(null, data),
      (answer) => {
        if ('errors' in answer) return show(answer.errors, 'server')
        clear()
        toast({ text: 'Kit salvo.' })
        if (kit) return
        // Saved once: from here on it is the page of that kit.
        setLeaving(true)
        router.replace(`/painel/itens/${answer.saved.id}`)
      },
    )
  }

  return (
    <>
      <FormTop title={kit ? 'Editar o kit' : 'Novo kit'} />
      <div ref={box} className="pn-edit">
        <ShopWindow
          card={{
            kind: 'kit',
            name: oneLine(name) || 'Nome do kit',
            quality,
            level: null,
            saleUnit: null,
            attributes: [],
            priceCents: cents,
            // Without a piece there is none to buy, as in the shop (availableStockSql).
            availableStock: chosen.length ? Math.min(...chosen.map((piece) => piece.stock)) : 0,
            separatePriceCents: separate > cents ? separate : null,
            category: { slug: KIT_CATEGORY, name: 'Kits' },
            sellerName,
            pieceRoles: roles,
            rating: shelf.rating,
            image: photo.image,
          }}
          neighbours={shelf.neighbours}
          photo={photo}
          help="A foto mostra o kit montado. JPEG, PNG ou WebP, até 12 MB."
          error={errors.photo}
          onPhoto={() => touch('photo')}
        />
        <form className="fl-card pn-paper" onSubmit={submit} noValidate>
          <section className="pn-sec">
            <NameField
              label="Nome do kit"
              value={name}
              quality={quality}
              error={errors.name}
              onChange={(typed) => {
                setName(typed)
                touch('name')
              }}
            />
            <QualityField value={quality} onChange={setQuality} />
          </section>
          <section className="pn-sec">
            <h2>Peças do kit</h2>
            <p>
              Cada peça é um item da loja. Quando o kit vende, o estoque das{' '}
              {chosen.length === 2 ? 'duas' : 'três'} baixa junto.
            </p>
            <ol className="pn-kit">
              {PIECE_ROLES.map((role) => {
                const piece = pieces[role]
                const label = pieceRoleLabel(role)
                return (
                  <li key={role} className="pn-piece">
                    <Slot
                      size="pn-cut"
                      tone="br"
                      well={piece && pieceWell(role, piece.image, photo.image)}
                    />
                    <p>
                      <b>{label}</b>
                      {piece?.name}
                      {piece ? (
                        <small>
                          {formatBRL(piece.priceCents)}, {pieceLeft(piece.stock)}
                        </small>
                      ) : null}
                    </p>
                    <button
                      type="button"
                      className="pn-btn2 is-sm"
                      aria-label={`${piece ? 'Trocar' : 'Escolher'}: ${label}`}
                      {...wrong(`${id}-pieces`, errors.pieces)}
                      onClick={() => setChoosing(role)}
                    >
                      {piece ? 'Trocar' : 'Escolher'}
                    </button>
                  </li>
                )
              })}
            </ol>
            <FieldError id={`${id}-pieces`} error={errors.pieces} />
          </section>
          <section className="pn-sec">
            <h2>Preço do kit</h2>
            <div className="pn-deal">
              <p>
                <span>Separado</span>
                <s>{formatBRL(separate)}</s>
              </p>
              <div className="pn-f">
                <label htmlFor={`${id}-price`}>No kit</label>
                <MoneyField
                  id={`${id}-price`}
                  value={price}
                  onChange={(typed) => {
                    setPrice(typed)
                    touch('price')
                  }}
                  {...invalid(`${id}-price`, errors.price)}
                />
              </div>
              {separate > cents ? (
                <p className="pn-eco">
                  O comprador economiza <b>{formatBRL(separate - cents)}</b>
                </p>
              ) : null}
            </div>
            <FieldError id={`${id}-price`} error={errors.price} />
          </section>
          <SaveBar
            active={active}
            onActive={setActive}
            disabled={photo.sending}
            pending={pending}
            problem={problem}
          >
            Salvar kit
          </SaveBar>
        </form>
      </div>
      {choosing ? (
        <PiecePicker
          role={choosing}
          current={pieces[choosing]}
          options={optionsFor(choosing)}
          onClose={() => setChoosing(null)}
          onChoose={(piece) => {
            setPieces({ ...pieces, [choosing]: piece })
            touch('pieces')
            setChoosing(null)
          }}
        />
      ) : null}
    </>
  )
}
