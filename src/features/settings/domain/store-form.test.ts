// The form "Dados da loja": what is stored of each field, and the sentence of each mistake.
import { describe, expect, it } from 'vitest'
import { demoSettings } from '@/features/demo/domain/demo-data'
import {
  checkStoreForm,
  firstStoreForm,
  isTaxId,
  storeFormOf,
  tidyStoreField,
  type StoreForm,
} from './store-form'

const form = (typed: Partial<StoreForm> = {}): StoreForm => ({
  deliveryMinutes: '30',
  opensAtHour: '9',
  closesAtHour: '23',
  minOrder: '5,00',
  pixExpiryMinutes: '15',
  autoConfirmDays: '3',
  whatsappUrl: '',
  discordUrl: '',
  legalName: 'BAU ESTELAR COMERCIO DIGITAL LTDA',
  legalTaxId: '11.222.333/0001-81',
  legalCity: 'Rio de Janeiro',
  legalEmail: 'equipe@bauestelar.example',
  ...typed,
})
const values = (typed: Partial<StoreForm> = {}) => {
  const result = checkStoreForm(form(typed))
  if ('errors' in result) throw new Error(JSON.stringify(result.errors))
  return result.values
}
const errors = (typed: Partial<StoreForm>) => {
  const result = checkStoreForm(form(typed))
  return 'errors' in result ? result.errors : {}
}

describe('what is stored', () => {
  it('the numbers as numbers, the money in cents, and nothing for what was left empty', () => {
    expect(values()).toEqual({
      deliveryMinutes: 30,
      opensAtHour: 9,
      closesAtHour: 23,
      minOrderCents: 500,
      pixExpiryMinutes: 15,
      autoConfirmDays: 3,
      whatsappUrl: null,
      discordUrl: null,
      legalName: 'BAU ESTELAR COMERCIO DIGITAL LTDA',
      legalTaxId: '11.222.333/0001-81',
      legalCity: 'Rio de Janeiro',
      legalEmail: 'equipe@bauestelar.example',
    })
    expect(values({ legalName: ' ', legalTaxId: '', legalCity: '', legalEmail: '' })).toMatchObject(
      {
        legalName: null,
        legalTaxId: null,
        legalCity: null,
        legalEmail: null,
      },
    )
  })

  it('what the form shows is what it stores again', () => {
    expect(
      storeFormOf({ ...demoSettings, deliveryMinutes: 30, opensAtHour: 9, closesAtHour: 23 }),
    ).toEqual(form())
  })

  it('the widest values that make sense', () => {
    expect(
      values({ opensAtHour: '0', closesAtHour: '24', minOrder: '0', deliveryMinutes: '1.440' }),
    ).toMatchObject({ opensAtHour: 0, closesAtHour: 24, minOrderCents: 0, deliveryMinutes: 1440 })
  })
})

describe('the numbers', () => {
  it.each<[keyof StoreForm, string[], string]>([
    [
      'deliveryMinutes',
      ['', '0', '1441', '-5', '2,5', 'meia hora'],
      'Escreva os minutos, de 1 a 1.440.',
    ],
    ['pixExpiryMinutes', ['', '4', '1441'], 'Escreva os minutos, de 5 a 1.440.'],
    ['autoConfirmDays', ['', '0', '31'], 'Escreva os dias, de 1 a 30.'],
    ['opensAtHour', ['', '24', '9h'], 'Escreva a hora, de 0 a 23.'],
    ['closesAtHour', ['', '0', '25'], 'Escreva a hora, de 1 a 24.'],
    ['minOrder', ['', 'cinco', '-1'], 'Escreva um valor, como 5,00.'],
    ['minOrder', ['10.000,01'], 'O valor vai até R$ 10.000,00.'],
  ])('%s', (field, typed, sentence) => {
    for (const value of typed)
      expect(errors({ [field]: value }), value).toEqual({ [field]: sentence })
  })

  it('the store closes after it opens, on the same day', () => {
    const sentence = 'A loja fecha depois de abrir, no mesmo dia. Meia-noite é 24.'
    expect(errors({ opensAtHour: '18', closesAtHour: '2' })).toEqual({ closesAtHour: sentence })
    expect(errors({ opensAtHour: '9', closesAtHour: '9' })).toEqual({ closesAtHour: sentence })
    // With the opening hour wrong, only that one is said.
    expect(Object.keys(errors({ opensAtHour: 'x', closesAtHour: '2' }))).toEqual(['opensAtHour'])
  })
})

describe('the links', () => {
  it.each([
    ['https://wa.me/5521999999999', 'https://wa.me/5521999999999'],
    ['wa.me/5521999999999', 'https://wa.me/5521999999999'],
    ['http://wa.me/5521999999999', 'https://wa.me/5521999999999'],
    [' https://api.whatsapp.com/send?phone=55219 ', 'https://api.whatsapp.com/send?phone=55219'],
    ['https://chat.whatsapp.com/AbC', 'https://chat.whatsapp.com/AbC'],
  ])('WhatsApp: %s', (typed, stored) => {
    expect(values({ whatsappUrl: typed }).whatsappUrl).toBe(stored)
  })

  it.each([
    ['https://discord.gg/abc123', 'https://discord.gg/abc123'],
    ['discord.com/invite/abc123', 'https://discord.com/invite/abc123'],
  ])('Discord: %s', (typed, stored) => {
    expect(values({ discordUrl: typed }).discordUrl).toBe(stored)
  })

  it.each([
    '21 99999-9999',
    'https://wa.me/',
    'https://wa.me.golpe.com/55',
    'https://golpe.com/wa.me/55',
    'https://wa.me@golpe.com/55',
    'https://x:y@wa.me/55',
    'https://wa.me:8080/55',
    'javascript:alert(1)//wa.me/55',
    'ftp://wa.me/55',
    'https://discord.gg/abc123',
    `https://wa.me/${'5'.repeat(300)}`,
  ])('not a WhatsApp link: %s', (typed) => {
    expect(errors({ whatsappUrl: typed })).toEqual({
      whatsappUrl: 'Cole o link do WhatsApp, como https://wa.me/5521999999999.',
    })
  })

  it('not a Discord link', () => {
    expect(errors({ discordUrl: 'https://wa.me/55' })).toEqual({
      discordUrl: 'Cole o link do convite, como https://discord.gg/abc123.',
    })
  })
})

describe('the company', () => {
  it('the CNPJ is stored as it is written on paper', () => {
    expect(values({ legalTaxId: '11222333000181' }).legalTaxId).toBe('11.222.333/0001-81')
    // The Receita Federal gives numbers with letters since July 2026.
    expect(values({ legalTaxId: '12abc34501de35' }).legalTaxId).toBe('12.ABC.345/01DE-35')
  })

  it.each([
    '11.222.333/0001-82',
    '11222333',
    '00.000.000/0000-00',
    'AA.AAA.AAA/AAAA-AA',
    'não tenho',
  ])('not a CNPJ: %s', (typed) => {
    expect(isTaxId(typed)).toBe(false)
    expect(errors({ legalTaxId: typed })).toEqual({
      legalTaxId: 'Esse CNPJ não existe. Confira os números.',
    })
  })

  it('the e-mail, and the size of each text', () => {
    for (const typed of ['equipe', 'equipe@', 'a b@c.com', 'a@b', `${'a'.repeat(300)}@b.com`]) {
      expect(errors({ legalEmail: typed }), typed).toEqual({
        legalEmail: 'Escreva um e-mail, como contato@sualoja.com.br.',
      })
    }
    expect(errors({ legalName: 'a'.repeat(121), legalCity: 'a'.repeat(81) })).toEqual({
      legalName: 'Use até 120 letras.',
      legalCity: 'Use até 80 letras.',
    })
  })
})

describe('the screen', () => {
  it('opens with numbers the store can be saved with before the first save', () => {
    expect(values(firstStoreForm)).toMatchObject({ minOrderCents: 500, legalName: null })
  })

  it('writes a number that was left as it will be stored, and leaves the rest as typed', () => {
    expect(tidyStoreField(form({ minOrder: '7' }), 'minOrder').minOrder).toBe('7,00')
    expect(tidyStoreField(form({ deliveryMinutes: '1.000' }), 'deliveryMinutes')).toEqual(
      form({ deliveryMinutes: '1000' }),
    )
    for (const typed of [form({ minOrder: 'sete' }), form({ closesAtHour: '99' })]) {
      expect(tidyStoreField(typed, 'minOrder').minOrder).toBe(typed.minOrder)
      expect(tidyStoreField(typed, 'closesAtHour').closesAtHour).toBe(typed.closesAtHour)
    }
    const link = form({ whatsappUrl: 'wa.me/5521' })
    expect(tidyStoreField(link, 'whatsappUrl')).toEqual(link)
  })
})
