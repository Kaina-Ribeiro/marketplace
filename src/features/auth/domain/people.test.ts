// The words and the address of the screen "Pessoas".
import { describe, expect, it } from 'vitest'
import { contactText, peopleHref, peopleQueryOf } from './people'

describe('the address', () => {
  it.each([
    [{}, '/painel/loja/pessoas'],
    [{ search: 'tio beto' }, '/painel/loja/pessoas?busca=tio+beto'],
    [{ pages: 2 }, '/painel/loja/pessoas?paginas=2'],
    [{ search: 'a', pages: 3 }, '/painel/loja/pessoas?busca=a&paginas=3'],
  ])('of %j is %s, and says the same again', (asked, href) => {
    expect(peopleHref(asked)).toBe(href)
    const params = Object.fromEntries(new URL(href, 'http://a.test').searchParams)
    expect(peopleQueryOf(params)).toEqual({ search: '', pages: 1, ...asked })
  })

  it('typed by hand, it is the first page', () => {
    for (const paginas of ['0', '-1', '1.5', '1000', 'x', ['2', '3']]) {
      expect(peopleQueryOf({ paginas, busca: ['a', 'b'] })).toEqual({ search: '', pages: 1 })
    }
  })
})

it('says the e-mail and how the person comes in, in words that stay together', () => {
  const text = (person: Parameters<typeof contactText>[0]) =>
    contactText(person).replaceAll(' ', '_')
  const person = { email: 'lumi@marketplace.test', source: 'Conta do Discord' }
  expect(text(person)).toBe('lumi@marketplace.test, pelo_Discord')
  expect(text({ ...person, source: 'Conta do Google' })).toBe('lumi@marketplace.test, pelo_Google')
  expect(text({ ...person, source: 'Conta de teste' })).toBe(
    'lumi@marketplace.test, conta_de_teste',
  )
  expect(text({ ...person, email: null })).toBe('Pelo_Discord')
})
