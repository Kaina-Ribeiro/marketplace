// Unit tests of the item and kit forms of the panel: what is accepted, and the words of each error.
import { describe, expect, it } from 'vitest'
import {
  checkItemForm,
  checkKitForm,
  itemSlug,
  MAX_ATTRIBUTES,
  MAX_PRICE_CENTS,
  MAX_STOCK,
  parsePrice,
  parseStock,
  stockAfter,
  type ItemForm,
  type KitForm,
} from './item-form'

const pearl: ItemForm = {
  name: 'Pérola de Força nível 4',
  category: 'perolas',
  quality: 'excellent',
  level: '4',
  price: '18,00',
  stock: '3',
  saleUnit: 'unidade',
  attributes: [{ label: 'Tipo', value: 'Pérola' }],
}
const errorsOf = (values: Partial<ItemForm>) => {
  const checked = checkItemForm({ ...pearl, ...values })
  return 'errors' in checked ? checked.errors : {}
}

describe('the item form', () => {
  it('gives the values to store', () => {
    expect(checkItemForm(pearl)).toEqual({
      values: {
        name: 'Pérola de Força nível 4',
        category: 'perolas',
        quality: 'excellent',
        level: 4,
        priceCents: 1800,
        stock: 3,
        saleUnit: 'unidade',
        attributes: [{ label: 'Tipo', value: 'Pérola' }],
      },
    })
  })

  it('tidies the spaces, and an empty level or sale unit is none', () => {
    expect(
      checkItemForm({
        ...pearl,
        name: '  Bênção \n  Celeste ',
        level: ' ',
        saleUnit: ' ',
        attributes: [
          { label: ' Tipo ', value: ' Evolução ' },
          { label: ' ', value: '' },
        ],
      }),
    ).toMatchObject({
      values: {
        name: 'Bênção Celeste',
        level: null,
        saleUnit: null,
        attributes: [{ label: 'Tipo', value: 'Evolução' }],
      },
    })
  })

  it.each<[string, Partial<ItemForm>, object]>([
    ['no name', { name: ' ' }, { name: 'Escreva o nome do item.' }],
    ['a name without a letter', { name: '★ !' }, { name: 'Escreva o nome do item.' }],
    ['a long name', { name: 'a'.repeat(81) }, { name: 'O nome vai até 80 letras.' }],
    ['no category', { category: '' }, { category: 'Escolha a categoria.' }],
    ['a quality of no item', { quality: 'epico' }, { quality: 'Escolha a qualidade.' }],
    ['a level 0', { level: '0' }, { level: 'O nível é um número de 1 a 999.' }],
    ['a level with words', { level: 'Nv. 4' }, { level: 'O nível é um número de 1 a 999.' }],
    ['no price', { price: '' }, { price: 'Escreva um preço, como 6,00.' }],
    ['a price of 0', { price: '0,00' }, { price: 'Escreva um preço, como 6,00.' }],
    ['a price too high', { price: '10.000,01' }, { price: 'O preço vai até R$ 10.000,00.' }],
    ['no stock', { stock: '' }, { stock: 'Escreva quantas unidades você tem, como 10.' }],
    ['a stock below 0', { stock: '-1' }, { stock: 'Escreva quantas unidades você tem, como 10.' }],
    ['a stock too high', { stock: '100000' }, { stock: 'O estoque vai até 99.999.' }],
    ['a long sale unit', { saleUnit: 'a'.repeat(41) }, { saleUnit: 'Use até 40 letras.' }],
    [
      'half an attribute',
      { attributes: [{ label: 'Tipo', value: ' ' }] },
      { attributes: 'Preencha o nome e o valor de cada atributo, ou tire a linha.' },
    ],
    [
      'a long attribute',
      { attributes: [{ label: 'Tipo', value: 'a'.repeat(81) }] },
      { attributes: 'O nome do atributo vai até 40 letras, e o valor até 80.' },
    ],
    [
      'too many attributes',
      { attributes: Array(MAX_ATTRIBUTES + 1).fill({ label: 'a', value: 'b' }) },
      { attributes: 'São até 12 atributos por item.' },
    ],
  ])('refuses %s', (_name, values, errors) => {
    expect(errorsOf(values)).toEqual(errors)
  })

  it('says everything that is wrong at once', () => {
    expect(Object.keys(errorsOf({ name: '', price: 'x', stock: 'x' }))).toEqual([
      'name',
      'price',
      'stock',
    ])
  })
})

describe('the kit form', () => {
  const kit: KitForm = {
    name: 'Kit Ronin',
    quality: 'epic',
    price: '69,99',
    pieces: { outfit: '1', hat: '2', weapon: '3' },
  }
  const errorsOfKit = (values: Partial<KitForm>) => {
    const checked = checkKitForm({ ...kit, ...values })
    return 'errors' in checked ? checked.errors : {}
  }

  it('gives the values to store, with the pieces in their order', () => {
    expect(checkKitForm({ ...kit, pieces: { weapon: '3', outfit: '1', hat: '' } })).toEqual({
      values: {
        name: 'Kit Ronin',
        quality: 'epic',
        priceCents: 6999,
        pieces: [
          { role: 'outfit', itemId: 1 },
          { role: 'weapon', itemId: 3 },
        ],
      },
    })
  })

  it.each<[string, Partial<KitForm>, object]>([
    ['no name', { name: '' }, { name: 'Escreva o nome do kit.' }],
    ['no quality', { quality: '' }, { quality: 'Escolha a qualidade.' }],
    ['no price', { price: '' }, { price: 'Escreva um preço, como 6,00.' }],
    [
      'one piece only',
      { pieces: { outfit: '1', hat: '', weapon: '' } },
      { pieces: 'Escolha pelo menos 2 peças.' },
    ],
    [
      'the same piece twice',
      { pieces: { outfit: '1', hat: '1', weapon: '' } },
      { pieces: 'Cada peça entra uma vez só no kit.' },
    ],
    [
      'a piece with an id no item can have',
      { pieces: { outfit: '1', hat: '3.000.000.000', weapon: '' } },
      { pieces: 'Uma das peças não pode entrar neste kit. Escolha outra.' },
    ],
    [
      'a piece that is not an id',
      { pieces: { outfit: '1', hat: 'x', weapon: '' } },
      { pieces: 'Uma das peças não pode entrar neste kit. Escolha outra.' },
    ],
  ])('refuses %s', (_name, values, errors) => {
    expect(errorsOfKit(values)).toEqual(errors)
  })
})

it('reads a price and a stock on their own, for the list', () => {
  expect(parsePrice('6,00')).toEqual({ value: 600 })
  expect(parsePrice('6,001')).toEqual({ error: 'Escreva um preço, como 6,00.' })
  expect(parsePrice('10.000,00')).toEqual({ value: MAX_PRICE_CENTS })
  expect(parseStock(' 1.000 ')).toEqual({ value: 1000 })
  expect(parseStock('0')).toEqual({ value: 0 })
  expect(parseStock('1,5')).toEqual({ error: 'Escreva quantas unidades você tem, como 10.' })
  expect(parseStock('99999')).toEqual({ value: MAX_STOCK })
})

describe('the stock after an edit', () => {
  it.each([
    ['nothing sold meanwhile', { seen: 3, wanted: 10, current: 3 }, 10],
    ['one sold meanwhile: it stays sold', { seen: 3, wanted: 10, current: 2 }, 9],
    ['only the rest of the form was edited', { seen: 3, wanted: 3, current: 1 }, 1],
    ['an order expired meanwhile: its unit stays back', { seen: 3, wanted: 4, current: 5 }, 6],
    ['fewer than what was sold', { seen: 3, wanted: 1, current: 1 }, 0],
    ['0 is none, whatever came back meanwhile', { seen: 1, wanted: 0, current: 4 }, 0],
    ['0 that was already there changes nothing', { seen: 0, wanted: 0, current: 2 }, 2],
    ['never above the limit', { seen: 0, wanted: MAX_STOCK, current: 5 }, MAX_STOCK],
  ])('%s', (_name, edit, after) => {
    expect(stockAfter(edit)).toBe(after)
  })
})

describe('the address of a new item', () => {
  it.each([
    ['Pérola de Força nível 4', 'perola-de-forca-nivel-4'],
    ['Cristais, pacote com 1.000', 'cristais-pacote-com-1000'],
    ['  Coroa (feminino)!  ', 'coroa-feminino'],
    ['a'.repeat(90), 'a'.repeat(80)],
    [`${'a'.repeat(79)} b`, 'a'.repeat(79)],
  ])('%s', (name, slug) => {
    expect(itemSlug(name)).toBe(slug)
  })
})
