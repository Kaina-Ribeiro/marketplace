// The checkout form's rules (spec, section 6): nicks, level 20, terms, quantity and the address.
import { describe, expect, it } from 'vitest'
import {
  alertText,
  checkForm,
  checkoutHref,
  cleanNick,
  parseQuantity,
  type CheckoutForm,
} from './checkout'

const filled: CheckoutForm = { nick: 'Rafa_OB', nickAgain: 'Rafa_OB', level20: true, terms: true }

describe('nicks', () => {
  it('accepts two equal nicks, ignoring the spaces at the ends', () => {
    expect(checkForm(filled)).toEqual({})
    expect(checkForm({ ...filled, nick: '  Rafa_OB ', nickAgain: 'Rafa_OB\t' })).toEqual({})
  })

  it.each([
    ['another case', 'Rafa_OB', 'rafa_ob'],
    ['another accent', 'José', 'Jose'],
    ['spaces in the middle', 'Rafa OB', 'Rafa  OB'],
  ])('refuses %s', (_name, nick, nickAgain) => {
    expect(checkForm({ ...filled, nick, nickAgain })).toEqual({
      nickAgain: 'Os dois nicks precisam ser iguais.',
    })
  })

  it('asks for the missing one', () => {
    expect(checkForm({ ...filled, nick: ' ', nickAgain: '' })).toEqual({
      nick: 'Digite o nick do personagem.',
    })
    expect(checkForm({ ...filled, nickAgain: '' })).toEqual({
      nickAgain: 'Digite o nick de novo, igual ao de cima.',
    })
  })

  it('keeps the nick as typed, without the spaces at the ends', () => {
    expect(cleanNick('  Zé  da_Silva ﻿\u0085')).toBe('Zé  da_Silva')
  })

  it.each([['\u0000'], ['Rafa\u0000'], ['Ra\nfa'], ['x'.repeat(61)]])(
    'refuses what no game nick has: %j',
    (nick) => {
      expect(checkForm({ ...filled, nick, nickAgain: nick })).toHaveProperty('nick')
    },
  )
})

describe('the two boxes', () => {
  it('asks for each one', () => {
    expect(checkForm({ ...filled, level20: false, terms: false })).toEqual({
      level20: 'Confirme o nível do personagem para continuar.',
      terms: 'Aceite os termos de compra para continuar.',
    })
  })
})

describe('alertText', () => {
  it('counts the fields', () => {
    expect(alertText({})).toBeNull()
    expect(alertText(checkForm({ ...filled, terms: false }))).toBe(
      'Confira 1 campo antes de pagar.',
    )
    expect(alertText(checkForm({ ...filled, level20: false, terms: false }))).toBe(
      'Confira 2 campos antes de pagar.',
    )
  })
})

describe('quantity', () => {
  it.each([
    ['2', 2],
    ['1', 1],
    ['0', 1],
    ['-3', 1],
    ['2.5', 1],
    ['1e3', 1],
    ['99999999999999999999', 1],
    ['', 1],
    [undefined, 1],
    [['2', '3'], 1],
  ])('reads %j from the address as %d', (value, quantity) => {
    expect(parseQuantity(value) ?? 1).toBe(quantity)
  })

  it('travels in the address of the checkout, which the login can return to', () => {
    expect(checkoutHref('kit-ronin', 1)).toBe('/comprar/kit-ronin')
    expect(checkoutHref('kit-ronin', 3)).toBe('/comprar/kit-ronin?qtd=3')
  })
})
