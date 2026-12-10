'use client'
// "Novo item" and "Editar o item": the form beside the shop window, whose card changes with each key
// (the panel prototype). The rules are the server's (checkItemForm), run here too.
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, type FormEvent } from 'react'
import { oneLine, wholeNumber } from '@/lib/form-fields'
import { brlInput, parseBRL } from '@/lib/money'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { useTypedEarly } from '@/lib/ui/use-typed-early'
import type { Quality } from '../../domain/card'
import {
  checkItemForm,
  NO_SELLER,
  type ItemForm as Typed,
  type ItemFormErrors,
} from '../../domain/item-form'
import { submitItem } from '../../server/panel-actions'
import type { PanelItemPage, Shelf } from '../../server/panel-items'
import { AttributeFields, rowsOf, type AttributeRow } from './AttributeFields'
import { MoneyField, StockField } from './fields'
import {
  FieldError,
  FormTop,
  invalid,
  NameField,
  QualityField,
  SaveBar,
  ShopWindow,
} from './form-parts'
import { useFormErrors } from './use-form-errors'
import { useItemPhoto } from './use-item-photo'

/** The choices of the form (getItemFormOptions). */
export type FormOptions = {
  categories: { slug: string; name: string }[]
  sellers: { id: number; name: string }[]
}

type Fields = Omit<Typed, 'attributes' | 'stock' | 'quality'> & { quality: Quality }

const fieldsOf = (item: PanelItemPage | null): Fields => ({
  name: item?.name ?? '',
  category: item?.categorySlug ?? '',
  quality: item?.quality ?? 'common',
  level: String(item?.level ?? ''),
  price: brlInput(item?.priceCents ?? 0),
  saleUnit: item?.saleUnit ?? '',
})

/** `item` is null for a new one. */
export function ItemForm({
  item,
  options: { categories, sellers },
  shelf,
}: {
  item: PanelItemPage | null
  options: FormOptions
  shelf: Shelf
}) {
  const id = useId()
  const router = useRouter()
  const toast = useToast()
  const box = useRef<HTMLDivElement>(null)
  useTypedEarly(box)
  const { pending, problem, send } = useSend()
  const photo = useItemPhoto(item?.image ?? null)
  const [fields, setFields] = useState(() => fieldsOf(item))
  const [rows, setRows] = useState<AttributeRow[]>(() =>
    rowsOf(item ? item.attributes : [{ label: 'Tipo', value: '' }]),
  )
  const [active, setActive] = useState(item?.active ?? true)
  // Only the owner has a choice; alone, or for a seller, it is the one who is there.
  const [seller, setSeller] = useState('')
  const chooses = !item && sellers.length > 1
  // The stock typed, and the one the screen was showing then: the server adds the difference (stockAfter).
  const stockNow = item?.availableStock ?? 1
  const [stock, setStock] = useState<{ typed: string; seen: number } | null>(null)
  const stockTyped = stock?.typed ?? String(stockNow)
  const [leaving, setLeaving] = useState(false)

  const checked = checkItemForm({ ...fields, stock: stockTyped, attributes: rows })
  const wrongNow: ItemFormErrors = 'errors' in checked ? { ...checked.errors } : {}
  if (chooses && !seller) wrongNow.seller = NO_SELLER
  const { errors, show, touch, clear } = useFormErrors(wrongNow, box)

  function set(field: keyof Fields, value: string) {
    setFields({ ...fields, [field]: value })
    touch(field)
  }
  function typeStock(typed: string) {
    setStock({ typed, seen: stock?.seen ?? stockNow })
    touch('stock')
  }
  /** The id of a field, and its sentence when it has one. */
  const field = (name: keyof typeof errors) => ({
    id: `${id}-${name}`,
    ...invalid(`${id}-${name}`, errors[name]),
  })
  const errorOf = (name: keyof typeof errors) => (
    <FieldError id={`${id}-${name}`} error={errors[name]} />
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || leaving || photo.sending) return
    if (Object.keys(wrongNow).length > 0) return show(wrongNow, 'form')
    const data = new FormData()
    data.set('id', item ? String(item.id) : '')
    data.set('vendedor', seller)
    data.set('nome', fields.name)
    data.set('categoria', fields.category)
    data.set('qualidade', fields.quality)
    data.set('nivel', fields.level)
    data.set('preco', fields.price)
    data.set('estoque', stockTyped)
    data.set('estoqueVisto', String(stock?.seen ?? stockNow))
    data.set('unidade', fields.saleUnit)
    for (const { label, value } of rows) {
      data.append('atributo', label)
      data.append('valor', value)
    }
    data.set('foto', photo.key)
    if (active) data.set('naLoja', '1')
    send(
      () => submitItem(null, data),
      (answer) => {
        if ('errors' in answer) return show(answer.errors, 'server')
        clear()
        setStock(null)
        toast({ text: 'Item salvo.' })
        if (item) return
        // Saved once: from here on it is the page of that item.
        setLeaving(true)
        router.replace(`/painel/itens/${answer.saved.id}`)
      },
    )
  }

  const sellerName = chooses
    ? sellers.find((each) => String(each.id) === seller)?.name
    : (item?.sellerName ?? sellers[0]?.name)
  return (
    <>
      <FormTop title={item ? 'Editar o item' : 'Novo item'} />
      <div ref={box} className="pn-edit">
        <ShopWindow
          card={{
            kind: 'item',
            name: oneLine(fields.name) || 'Nome do item',
            quality: fields.quality,
            level: wholeNumber(fields.level) || null,
            saleUnit: oneLine(fields.saleUnit) || null,
            attributes: rows.filter(({ label, value }) => label.trim() && value.trim()),
            priceCents: parseBRL(fields.price) ?? 0,
            availableStock: wholeNumber(stockTyped) ?? 0,
            separatePriceCents: null,
            category: {
              slug: fields.category,
              name: categories.find(({ slug }) => slug === fields.category)?.name ?? '',
            },
            sellerName: sellerName ?? '',
            pieceRoles: [],
            rating: shelf.rating,
            image: photo.image,
          }}
          neighbours={shelf.neighbours}
          photo={photo}
          help="Um print do item no jogo serve. JPEG, PNG ou WebP, até 12 MB."
          error={errors.photo}
          onPhoto={() => touch('photo')}
        />
        <form className="fl-card pn-paper" onSubmit={submit} noValidate>
          <section className="pn-sec">
            <NameField
              label="Nome do item"
              value={fields.name}
              quality={fields.quality}
              error={errors.name}
              onChange={(name) => set('name', name)}
            />
            <QualityField value={fields.quality} onChange={(quality) => set('quality', quality)} />
            <div className="pn-row">
              <div className="pn-f">
                <label htmlFor={`${id}-category`}>Categoria</label>
                <select
                  className="pn-in"
                  value={fields.category}
                  onChange={(event) => set('category', event.target.value)}
                  {...field('category')}
                >
                  {fields.category ? null : <option value="">Escolha a categoria</option>}
                  {categories.map(({ slug, name }) => (
                    <option key={slug} value={slug}>
                      {name}
                    </option>
                  ))}
                </select>
                {errorOf('category')}
              </div>
              <div className="pn-f">
                <label htmlFor={`${id}-level`}>Nível</label>
                <input
                  className="pn-in"
                  inputMode="numeric"
                  autoComplete="off"
                  value={fields.level}
                  onChange={(event) => set('level', event.target.value)}
                  {...field('level')}
                />
                <small>Deixe vazio se o item não tem nível.</small>
                {errorOf('level')}
              </div>
            </div>
            {chooses ? (
              <div className="pn-f">
                <label htmlFor={`${id}-seller`}>Quem vende</label>
                <select
                  className="pn-in"
                  value={seller}
                  onChange={(event) => {
                    setSeller(event.target.value)
                    touch('seller')
                  }}
                  {...field('seller')}
                >
                  {seller ? null : <option value="">Escolha quem vende</option>}
                  {sellers.map((each) => (
                    <option key={each.id} value={each.id}>
                      {each.name}
                    </option>
                  ))}
                </select>
                {errorOf('seller')}
              </div>
            ) : null}
          </section>
          <section className="pn-sec">
            <h2>Preço e estoque</h2>
            <div className="pn-trio">
              <div className="pn-f">
                <label htmlFor={`${id}-price`}>Preço</label>
                <MoneyField
                  value={fields.price}
                  onChange={(price) => set('price', price)}
                  {...field('price')}
                />
                {errorOf('price')}
              </div>
              <div className="pn-f">
                <label htmlFor={`${id}-stock`}>Estoque</label>
                <StockField
                  value={stockTyped}
                  units={wholeNumber(stockTyped) ?? 0}
                  onChange={typeStock}
                  onStep={(units) => typeStock(String(units))}
                  {...field('stock')}
                />
                {errorOf('stock')}
              </div>
              <div className="pn-f">
                <label htmlFor={`${id}-saleUnit`}>Vendido por</label>
                <input
                  className="pn-in"
                  placeholder="unidade"
                  autoComplete="off"
                  value={fields.saleUnit}
                  onChange={(event) => set('saleUnit', event.target.value)}
                  {...field('saleUnit')}
                />
                <small>Por exemplo: pacote com 1.000.</small>
                {errorOf('saleUnit')}
              </div>
            </div>
          </section>
          <section className="pn-sec">
            <h2>Atributos</h2>
            <p>Aparecem na página do item, nesta ordem.</p>
            <AttributeFields rows={rows} error={errors.attributes} onChange={setRows} />
          </section>
          <SaveBar
            active={active}
            onActive={setActive}
            disabled={photo.sending}
            pending={pending}
            problem={problem}
          >
            Salvar item
          </SaveBar>
        </form>
      </div>
    </>
  )
}
