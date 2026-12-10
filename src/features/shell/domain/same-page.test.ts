// Where a link that points at the page already on the screen takes it: Next.js does nothing for the
// address that is already in the bar, so "Mais vendidos" worked only once.
import { describe, expect, it } from 'vitest'
import { samePageTarget } from './same-page'

const home = 'https://marketplace.test/'

describe('samePageTarget', () => {
  it('is the section when its address is already the one in the bar', () => {
    expect(samePageTarget('/#mais', `${home}#mais`)).toEqual({ to: 'section', id: 'mais' })
    expect(samePageTarget('#perguntas', `${home}#perguntas`)).toEqual({
      to: 'section',
      id: 'perguntas',
    })
  })

  it('is the top of the page for a link to the page itself, without a section', () => {
    expect(samePageTarget('/', home)).toEqual({ to: 'top' })
    expect(samePageTarget('/itens?q=bolsa', 'https://marketplace.test/itens?q=bolsa')).toEqual({
      to: 'top',
    })
  })

  it('reads a section name that is not plain letters', () => {
    expect(samePageTarget('/#avalia%C3%A7%C3%B5es', `${home}#avalia%C3%A7%C3%B5es`)).toEqual({
      to: 'section',
      id: 'avaliações',
    })
  })

  it('is null when the address changes, so Next.js navigates and scrolls', () => {
    expect(samePageTarget('/#cats', `${home}#mais`)).toBeNull()
    expect(samePageTarget('/#mais', home)).toBeNull()
    expect(samePageTarget('/', `${home}#mais`)).toBeNull()
    expect(samePageTarget('/#mais', 'https://marketplace.test/itens')).toBeNull()
    expect(samePageTarget('/itens?q=bolsa', 'https://marketplace.test/itens?q=mala')).toBeNull()
    expect(samePageTarget('https://outro.test/', home)).toBeNull()
  })
})
