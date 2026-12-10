// The form "Dados da loja" of the panel (pure): what is stored of each field, and the words of each error.
import { fieldReader, oneLine, wholeNumber, type Read } from '@/lib/form-fields'
import { brlInput, formatBRL, parseBRL } from '@/lib/money'
import type { DeliveryTime } from './store-hours'

const MAX_MIN_ORDER_CENTS = 1_000_000
const MAX_URL_LENGTH = 200
export const MAX_LEGAL_NAME_LENGTH = 120
export const MAX_LEGAL_CITY_LENGTH = 80
const MAX_EMAIL_LENGTH = 254

/** What the owner changes of `settings` here. The legal texts have a screen of their own. */
export type StoreValues = DeliveryTime & {
  minOrderCents: number
  pixExpiryMinutes: number
  autoConfirmDays: number
  whatsappUrl: string | null
  discordUrl: string | null
  legalName: string | null
  legalTaxId: string | null
  legalCity: string | null
  legalEmail: string | null
}

/** The form as typed. */
export type StoreForm = Record<Exclude<keyof StoreValues, 'minOrderCents'> | 'minOrder', string>

/** The name of each field when the form is sent. */
export const storeFieldNames: Record<keyof StoreForm, string> = {
  deliveryMinutes: 'entrega',
  opensAtHour: 'abre',
  closesAtHour: 'fecha',
  minOrder: 'minimo',
  pixExpiryMinutes: 'pix',
  autoConfirmDays: 'confirma',
  whatsappUrl: 'whatsapp',
  discordUrl: 'discord',
  legalName: 'razao',
  legalTaxId: 'cnpj',
  legalCity: 'cidade',
  legalEmail: 'email',
}

/** The sentence under each field that needs attention. */
export type StoreFormErrors = Partial<Record<keyof StoreForm, string>>

/** The form as the screen opens it. */
export function storeFormOf(values: StoreValues): StoreForm {
  return {
    deliveryMinutes: String(values.deliveryMinutes),
    opensAtHour: String(values.opensAtHour),
    closesAtHour: String(values.closesAtHour),
    minOrder: brlInput(values.minOrderCents),
    pixExpiryMinutes: String(values.pixExpiryMinutes),
    autoConfirmDays: String(values.autoConfirmDays),
    whatsappUrl: values.whatsappUrl ?? '',
    discordUrl: values.discordUrl ?? '',
    legalName: values.legalName ?? '',
    legalTaxId: values.legalTaxId ?? '',
    legalCity: values.legalCity ?? '',
    legalEmail: values.legalEmail ?? '',
  }
}

/** What the screen suggests before the first save: the numbers chosen for the demo store. */
export const firstStoreForm: StoreForm = storeFormOf({
  deliveryMinutes: 30,
  opensAtHour: 9,
  closesAtHour: 23,
  minOrderCents: 500,
  pixExpiryMinutes: 15,
  autoConfirmDays: 3,
  whatsappUrl: null,
  discordUrl: null,
  legalName: null,
  legalTaxId: null,
  legalCity: null,
  legalEmail: null,
})

const numberFields: readonly (keyof StoreForm)[] = [
  'deliveryMinutes',
  'opensAtHour',
  'closesAtHour',
  'minOrder',
  'pixExpiryMinutes',
  'autoConfirmDays',
]

/** A number as it will be stored ("7" is "7,00", "1.000" is "1000"), once the person leaves its field. */
export function tidyStoreField(form: StoreForm, field: keyof StoreForm): StoreForm {
  if (!numberFields.includes(field)) return form
  const only = { ...firstStoreForm, opensAtHour: '0', closesAtHour: '24', [field]: form[field] }
  const checked = checkStoreForm(only)
  return 'errors' in checked ? form : { ...form, [field]: storeFormOf(checked.values)[field] }
}

function parseNumber(typed: string, what: string, min: number, max: number): Read<number> {
  const number = wholeNumber(typed)
  if (number === null || number < min || number > max) {
    return { error: `Escreva ${what}, de ${min} a ${max.toLocaleString('pt-BR')}.` }
  }
  return { value: number }
}

/** 0 is a store without a minimum. */
function parseMinOrder(typed: string): Read<number> {
  const cents = parseBRL(typed)
  if (cents === null) return { error: 'Escreva um valor, como 5,00.' }
  if (cents > MAX_MIN_ORDER_CENTS) {
    return { error: `O valor vai até ${formatBRL(MAX_MIN_ORDER_CENTS).replace(/\s/g, ' ')}.` }
  }
  return { value: cents }
}

/** A link to one of these sites, with or without the "https://". Anything else never becomes a button. */
function parseLink(typed: string, hosts: readonly string[], error: string): Read<string | null> {
  const text = typed.trim()
  if (!text) return { value: null }
  const address = `https://${text.replace(/^https?:\/\//i, '')}`
  const url = URL.canParse(address) ? new URL(address) : null
  const known =
    url !== null &&
    hosts.includes(url.hostname) &&
    url.host === url.hostname &&
    !url.username &&
    !url.password &&
    url.pathname.length > 1
  return known && url.href.length <= MAX_URL_LENGTH ? { value: url.href } : { error }
}

function parseText(typed: string, max: number): Read<string | null> {
  const text = oneLine(typed)
  return text.length > max ? { error: `Use até ${max} letras.` } : { value: text || null }
}

const taxIdCharacters = (typed: string) => typed.replace(/[\s./-]/g, '').toUpperCase()

/** One check digit of a CNPJ. A letter counts as its ASCII code less 48, as the Receita Federal defines it. */
function checkDigit(characters: string): number {
  const sum = [...characters]
    .reverse()
    .reduce((total, one, index) => total + (one.charCodeAt(0) - 48) * (2 + (index % 8)), 0)
  return sum % 11 < 2 ? 0 : 11 - (sum % 11)
}

/** Whether it is a CNPJ: 12 numbers or letters, and the two check digits they give. */
export function isTaxId(typed: string): boolean {
  const characters = taxIdCharacters(typed)
  if (!/^[0-9A-Z]{12}\d{2}$/.test(characters) || /^0+$/.test(characters)) return false
  const body = characters.slice(0, 12)
  const first = checkDigit(body)
  return characters === `${body}${first}${checkDigit(`${body}${first}`)}`
}

function parseTaxId(typed: string): Read<string | null> {
  if (!typed.trim()) return { value: null }
  if (!isTaxId(typed)) return { error: 'Esse CNPJ não existe. Confira os números.' }
  return {
    value: taxIdCharacters(typed).replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5'),
  }
}

function parseEmail(typed: string): Read<string | null> {
  const email = typed.trim()
  if (!email) return { value: null }
  return email.length <= MAX_EMAIL_LENGTH && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]+$/.test(email)
    ? { value: email }
    : { error: 'Escreva um e-mail, como contato@sualoja.com.br.' }
}

/** What to store, or what is wrong with the form. */
export function checkStoreForm(
  form: StoreForm,
): { values: StoreValues } | { errors: StoreFormErrors } {
  const { errors, read } = fieldReader<keyof StoreForm>()
  const values: StoreValues = {
    deliveryMinutes: read(
      'deliveryMinutes',
      parseNumber(form.deliveryMinutes, 'os minutos', 1, 1440),
    ),
    opensAtHour: read('opensAtHour', parseNumber(form.opensAtHour, 'a hora', 0, 23)),
    closesAtHour: read('closesAtHour', parseNumber(form.closesAtHour, 'a hora', 1, 24)),
    minOrderCents: read('minOrder', parseMinOrder(form.minOrder)),
    pixExpiryMinutes: read(
      'pixExpiryMinutes',
      parseNumber(form.pixExpiryMinutes, 'os minutos', 5, 1440),
    ),
    autoConfirmDays: read('autoConfirmDays', parseNumber(form.autoConfirmDays, 'os dias', 1, 30)),
    whatsappUrl: read(
      'whatsappUrl',
      parseLink(
        form.whatsappUrl,
        ['wa.me', 'whatsapp.com', 'www.whatsapp.com', 'api.whatsapp.com', 'chat.whatsapp.com'],
        'Cole o link do WhatsApp, como https://wa.me/5521999999999.',
      ),
    ),
    discordUrl: read(
      'discordUrl',
      parseLink(
        form.discordUrl,
        ['discord.gg', 'discord.com', 'www.discord.com'],
        'Cole o link do convite, como https://discord.gg/abc123.',
      ),
    ),
    legalName: read('legalName', parseText(form.legalName, MAX_LEGAL_NAME_LENGTH)),
    legalTaxId: read('legalTaxId', parseTaxId(form.legalTaxId)),
    legalCity: read('legalCity', parseText(form.legalCity, MAX_LEGAL_CITY_LENGTH)),
    legalEmail: read('legalEmail', parseEmail(form.legalEmail)),
  }
  if (!errors.opensAtHour && !errors.closesAtHour && values.closesAtHour <= values.opensAtHour) {
    errors.closesAtHour = 'A loja fecha depois de abrir, no mesmo dia. Meia-noite é 24.'
  }
  return Object.keys(errors).length > 0 ? { errors } : { values }
}
