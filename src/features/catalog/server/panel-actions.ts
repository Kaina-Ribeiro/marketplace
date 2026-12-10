'use server'

// What the buttons and fields of the panel's items call. A server action is a public endpoint: what arrives
// is checked here again, and who may write is decided in ./edit-items.ts. After a change the page is drawn
// again; the shop reads the database at each visit, so it needs nothing else.
import 'server-only'

import { refresh } from 'next/cache'
import { z } from 'zod'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { formAlert } from '@/lib/form-alert'
import {
  parsePrice,
  parseStock,
  type ItemFormErrors,
  type KitFormErrors,
} from '../domain/item-form'
import { MAX_RANKING } from '../domain/panel-items'
import {
  changePrice,
  changeStock,
  saveItem,
  saveKit,
  showInStore,
  type Change,
  type SavedItem,
} from './edit-items'
import { saveRanking } from './ranking'

/** What a form shows after it was sent: the item is saved, or what is wrong with each field. */
export type FormAnswer<Errors> = { saved: SavedItem } | { errors: Errors; alert: string }

const itemId = z.int32().positive()

/** The fields the page fills in by itself. A wrong one never comes from the page: it is an error. */
const hiddenNumber = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number)
const optionalId = z.union([
  z.literal('').transform(() => null),
  hiddenNumber.pipe(z.int32().positive()),
])

const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '')

/** A refused access ends like in every page of the panel. */
const refused = (error: unknown) => answerAccessError(error, '/painel')

function answer<Errors extends object>(result: SavedItem | { errors: Errors }): FormAnswer<Errors> {
  if ('errors' in result) {
    return { errors: result.errors, alert: formAlert(result.errors, 'salvar') ?? '' }
  }
  refresh()
  return { saved: { id: result.id, slug: result.slug } }
}

/**
 * "Salvar item". Fields: `id` (empty for a new one), `nome`, `categoria` (slug), `qualidade`, `nivel`,
 * `preco`, `estoque`, `estoqueVisto` (the stock the page was drawn with), `unidade`, `atributo` and `valor`
 * (one pair per line), `foto` (the key of a new photo), `vendedor` (the owner, on a new item) and `naLoja`.
 */
export async function submitItem(
  _previous: FormAnswer<ItemFormErrors> | null,
  data: FormData,
): Promise<FormAnswer<ItemFormErrors>> {
  const id = optionalId.parse(text(data.get('id')))
  const target =
    id === null
      ? { id, sellerId: optionalId.parse(text(data.get('vendedor'))) ?? undefined }
      : { id, stockSeen: hiddenNumber.parse(data.get('estoqueVisto')) }
  const values = data.getAll('valor')
  const form = {
    name: text(data.get('nome')),
    category: text(data.get('categoria')),
    quality: text(data.get('qualidade')),
    level: text(data.get('nivel')),
    price: text(data.get('preco')),
    stock: text(data.get('estoque')),
    saleUnit: text(data.get('unidade')),
    attributes: data
      .getAll('atributo')
      .map((label, index) => ({ label: text(label), value: text(values[index] ?? null) })),
  }
  const extras = { photo: text(data.get('foto')) || null, active: data.has('naLoja') }
  return answer(await saveItem(await getCurrentUser(), target, form, extras).catch(refused))
}

/**
 * "Salvar kit". Fields: `id` (empty for a new one), `nome`, `qualidade`, `preco`, `roupa`, `chapeu` and
 * `arma` (the id of the item in each place, or empty), `foto` (the key of a new photo) and `naLoja`.
 */
export async function submitKit(
  _previous: FormAnswer<KitFormErrors> | null,
  data: FormData,
): Promise<FormAnswer<KitFormErrors>> {
  const id = optionalId.parse(text(data.get('id')))
  const form = {
    name: text(data.get('nome')),
    quality: text(data.get('qualidade')),
    price: text(data.get('preco')),
    pieces: {
      outfit: text(data.get('roupa')),
      hat: text(data.get('chapeu')),
      weapon: text(data.get('arma')),
    },
  }
  const extras = { photo: text(data.get('foto')) || null, active: data.has('naLoja') }
  return answer(await saveKit(await getCurrentUser(), id, form, extras).catch(refused))
}

async function changed<Value>(change: Promise<Change<Value>>): Promise<Change<Value>> {
  const result = await change.catch(refused)
  refresh()
  return result
}

/** The price typed in the list. "Desfazer" sends back `brlInput(before)`. */
export async function updatePrice(
  id: number,
  typed: string,
): Promise<Change<number> | { error: string }> {
  const item = itemId.parse(id)
  const price = parsePrice(z.string().parse(typed))
  if ('error' in price) return price
  return changed(changePrice(await getCurrentUser(), item, price.value))
}

/**
 * The stock typed in the list, or one more or less, with the stock the list was showing (`seen`). "Desfazer"
 * sends `seen: after` and the `before` of the answer, which may not be what the list showed.
 */
export async function updateStock(
  id: number,
  seen: number,
  typed: string,
): Promise<Change<number> | { error: string }> {
  const item = itemId.parse(id)
  const shown = z.int32().nonnegative().parse(seen)
  const stock = parseStock(z.string().parse(typed))
  if ('error' in stock) return stock
  return changed(changeStock(await getCurrentUser(), item, { seen: shown, wanted: stock.value }))
}

/** The switch "Na loja" / "Escondido". */
export async function updateShown(id: number, shown: boolean): Promise<Change<boolean>> {
  const [item, active] = [itemId.parse(id), z.boolean().parse(shown)]
  return changed(showInStore(await getCurrentUser(), item, active))
}

/**
 * The owner's best sellers, the whole list in its order, to add, remove or move an item. "Desfazer" sends
 * the `before` of the answer.
 */
export async function updateRanking(ids: number[]): Promise<Change<number[]>> {
  const list = z.array(itemId).max(MAX_RANKING).parse(ids)
  return changed(saveRanking(await getCurrentUser(), list))
}
