// The item and kit forms of the panel (pure): what they ask for, the words of each error and what is
// stored. The screen may run these rules while the person types; the server runs them on what arrives.
import { fieldReader, oneLine, wholeNumber, type Read } from '@/lib/form-fields'
import { formatBRL, parseBRL } from '@/lib/money'
import type { Attribute, PieceRole, Quality } from './card'

export const MAX_NAME_LENGTH = 80
export const MAX_SALE_UNIT_LENGTH = 40
export const MAX_ATTRIBUTES = 12
export const MAX_ATTRIBUTE_LABEL_LENGTH = 40
export const MAX_ATTRIBUTE_VALUE_LENGTH = 80
export const MAX_LEVEL = 999
export const MAX_PRICE_CENTS = 1_000_000
export const MAX_STOCK = 99_999

/** A kit is drawn as pieces that come together, one per place: at least this many. */
export const MIN_PIECES = 2

/** The category every kit is in (its slug). The item form does not offer it. */
export const KIT_CATEGORY = 'kits'

/** The places of a kit, in the order the kit shows them. */
export const PIECE_ROLES: readonly PieceRole[] = ['outfit', 'hat', 'weapon']

const QUALITIES: readonly string[] = [
  'common',
  'rare',
  'excellent',
  'epic',
] satisfies readonly Quality[]

/** The item form as typed. `category` is a slug; the photo is sent before and arrives as its key. */
export type ItemForm = {
  name: string
  category: string
  quality: string
  level: string
  price: string
  stock: string
  saleUnit: string
  attributes: Attribute[]
}

/** What an item stores of its form. */
export type ItemValues = {
  name: string
  category: string
  quality: Quality
  level: number | null
  priceCents: number
  stock: number
  saleUnit: string | null
  attributes: Attribute[]
}

/** The kit form as typed: the id of the item in each place, or nothing. */
export type KitForm = {
  name: string
  quality: string
  price: string
  pieces: Record<PieceRole, string>
}

/** What a kit stores of its form. */
export type KitValues = {
  name: string
  quality: Quality
  priceCents: number
  pieces: { role: PieceRole; itemId: number }[]
}

/** The sentence under each field that needs attention. `photo` and `seller` are found by the server. */
export type ItemFormErrors = Partial<Record<keyof ItemForm | 'photo' | 'seller', string>>
export type KitFormErrors = Partial<Record<keyof KitForm | 'photo', string>>

/** What the server finds wrong with the pieces: not of this seller, or not an item of the game server. */
export const WRONG_PIECE = 'Uma das peças não pode entrar neste kit. Escolha outra.'

/** Nothing chosen, or a category that does not exist. */
export const UNKNOWN_CATEGORY = 'Escolha a categoria.'

/** The owner's new item, while the store has more than one seller. */
export const NO_SELLER = 'Escolha quem vende este item.'

const UNKNOWN_PRICE = 'Escreva um preço, como 6,00.'
const UNKNOWN_STOCK = 'Escreva quantas unidades você tem, como 10.'

/** The id of an item, or 0, which no item has. Nine digits always fit the column. */
const itemId = (text: string) => (/^\d{1,9}$/.test(text) ? Number(text) : 0)

/** The price of an item, in cents. */
export function parsePrice(typed: string): Read<number> {
  const cents = parseBRL(typed)
  if (!cents) return { error: UNKNOWN_PRICE }
  if (cents > MAX_PRICE_CENTS) {
    return { error: `O preço vai até ${formatBRL(MAX_PRICE_CENTS).replace(/\s/g, ' ')}.` }
  }
  return { value: cents }
}

/** The units of an item; 0 is sold out. */
export function parseStock(typed: string): Read<number> {
  const units = wholeNumber(typed)
  if (units === null) return { error: UNKNOWN_STOCK }
  if (units > MAX_STOCK) return { error: 'O estoque vai até 99.999.' }
  return { value: units }
}

function parseName(typed: string, what: 'item' | 'kit'): Read<string> {
  const name = oneLine(typed)
  // The address is made of its letters and numbers.
  if (itemSlug(name) === '') return { error: `Escreva o nome do ${what}.` }
  if (name.length > MAX_NAME_LENGTH) return { error: `O nome vai até ${MAX_NAME_LENGTH} letras.` }
  return { value: name }
}

const parseQuality = (typed: string): Read<Quality> =>
  QUALITIES.includes(typed) ? { value: typed as Quality } : { error: 'Escolha a qualidade.' }

function parseLevel(typed: string): Read<number | null> {
  if (typed.trim() === '') return { value: null }
  const level = wholeNumber(typed)
  if (!level || level > MAX_LEVEL) return { error: `O nível é um número de 1 a ${MAX_LEVEL}.` }
  return { value: level }
}

function parseSaleUnit(typed: string): Read<string | null> {
  const unit = oneLine(typed)
  if (unit.length > MAX_SALE_UNIT_LENGTH)
    return { error: `Use até ${MAX_SALE_UNIT_LENGTH} letras.` }
  return { value: unit || null }
}

/** The lines that were left empty are dropped. */
function parseAttributes(typed: readonly Attribute[]): Read<Attribute[]> {
  const attributes = typed
    .map(({ label, value }) => ({ label: oneLine(label), value: oneLine(value) }))
    .filter(({ label, value }) => label || value)
  if (attributes.some(({ label, value }) => !label || !value)) {
    return { error: 'Preencha o nome e o valor de cada atributo, ou tire a linha.' }
  }
  const long = attributes.some(
    ({ label, value }) =>
      label.length > MAX_ATTRIBUTE_LABEL_LENGTH || value.length > MAX_ATTRIBUTE_VALUE_LENGTH,
  )
  if (long) {
    return {
      error: `O nome do atributo vai até ${MAX_ATTRIBUTE_LABEL_LENGTH} letras, e o valor até ${MAX_ATTRIBUTE_VALUE_LENGTH}.`,
    }
  }
  if (attributes.length > MAX_ATTRIBUTES) {
    return { error: `São até ${MAX_ATTRIBUTES} atributos por item.` }
  }
  return { value: attributes }
}

function parsePieces(typed: KitForm['pieces']): Read<KitValues['pieces']> {
  const chosen = PIECE_ROLES.filter((role) => typed[role].trim() !== '')
  if (chosen.length < MIN_PIECES) return { error: `Escolha pelo menos ${MIN_PIECES} peças.` }
  const pieces = chosen.map((role) => ({ role, itemId: itemId(typed[role]) }))
  if (pieces.some((piece) => piece.itemId === 0)) return { error: WRONG_PIECE }
  if (new Set(pieces.map((piece) => piece.itemId)).size < pieces.length) {
    return { error: 'Cada peça entra uma vez só no kit.' }
  }
  return { value: pieces }
}

/** The item to store, or what is wrong with the form. */
export function checkItemForm(form: ItemForm): { values: ItemValues } | { errors: ItemFormErrors } {
  const { errors, read } = fieldReader<keyof ItemForm>()
  const values: ItemValues = {
    name: read('name', parseName(form.name, 'item')),
    category: form.category,
    quality: read('quality', parseQuality(form.quality)),
    level: read('level', parseLevel(form.level)),
    priceCents: read('price', parsePrice(form.price)),
    stock: read('stock', parseStock(form.stock)),
    saleUnit: read('saleUnit', parseSaleUnit(form.saleUnit)),
    attributes: read('attributes', parseAttributes(form.attributes)),
  }
  if (!form.category) errors.category = UNKNOWN_CATEGORY
  return Object.keys(errors).length > 0 ? { errors } : { values }
}

/** The kit to store, or what is wrong with the form. */
export function checkKitForm(form: KitForm): { values: KitValues } | { errors: KitFormErrors } {
  const { errors, read } = fieldReader<keyof KitForm>()
  const values: KitValues = {
    name: read('name', parseName(form.name, 'kit')),
    quality: read('quality', parseQuality(form.quality)),
    priceCents: read('price', parsePrice(form.price)),
    pieces: read('pieces', parsePieces(form.pieces)),
  }
  return Object.keys(errors).length > 0 ? { errors } : { values }
}

/**
 * The stock an edit leaves. The screen says what it showed (`seen`) and what the person wants (`wanted`),
 * and the difference goes on top of the stock of now (`current`): what was sold or given back since the
 * page was drawn stays as it is. Wanting 0 is having none to sell, whatever the stock is now.
 */
export function stockAfter(edit: { seen: number; wanted: number; current: number }): number {
  const { seen, wanted, current } = edit
  if (wanted === seen) return current
  if (wanted === 0) return 0
  return Math.min(MAX_STOCK, Math.max(0, current + wanted - seen))
}

/** The address of an item with this name, "perola-de-forca-nivel-4"; '' without a letter or number. */
export function itemSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\d)\.(?=\d{3})/g, '$1')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_NAME_LENGTH)
    .replace(/^-+|-+$/g, '')
}
