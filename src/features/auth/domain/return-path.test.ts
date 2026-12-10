// Unit tests for `?voltar=`: only a path of this site is accepted, everything else goes home.
import { describe, expect, it } from 'vitest'
import { landingPath, loginErrorOf, loginHref, safeReturnPath } from './return-path'

describe('safeReturnPath', () => {
  it.each([
    '/',
    '/itens',
    '/item/perola-de-forca-nivel-4',
    '/itens?categoria=perolas&qualidade=epico&q=p%C3%A9rola',
    '/itens?q=a//b',
    '/item/x#atributos',
  ])('keeps %s', (path) => {
    expect(safeReturnPath(path)).toBe(path)
  })

  it.each([
    ['nothing', undefined],
    ['an empty value', ''],
    ['a repeated parameter', ['/itens', '/kit']],
    ['a path without the first slash', 'itens'],
    ['another site', 'https://evil.example'],
    ['another site without the scheme', '//evil.example'],
    ['a backslash', '/\\evil.example'],
    ['a backslash later in the path', '/itens\\..\\evil'],
    ['a script', 'javascript:alert(1)'],
    ['a space before the slash', ' //evil.example'],
    ['a tab browsers drop', '/\t/evil.example'],
    ['a line break', '/itens\r\nSet-Cookie: a=b'],
    ['an encoded second slash', '/%2Fevil.example'],
    ['an encoded second slash, lower case', '/%2fevil.example'],
    ['an encoded backslash', '/%5Cevil.example'],
    ['a twice encoded second slash', '/%252Fevil.example'],
    ['a twice encoded backslash', '/%255Cevil.example'],
    ['an encoded line break', '/itens%0d%0aSet-Cookie:a=b'],
    ['a dot segment that leaves a double slash', '/.//evil.example'],
    ['a parent segment that leaves a double slash', '/x/..//evil.example'],
    ['an encoded dot segment', '/%2e//evil.example'],
    ['broken encoding', '/%E0%A4%A'],
    ['the login page itself', '/entrar'],
    ['the login page with its own return', '/entrar?voltar=/itens'],
    ['an API route', '/api/auth/callback/discord?code=x'],
    ['a huge value', `/${'a'.repeat(3000)}`],
  ])('sends %s to the home', (_name, value) => {
    expect(safeReturnPath(value)).toBe('/')
  })

  it('keeps pages whose address only starts like the login page', () => {
    expect(safeReturnPath('/entrar-no-jogo')).toBe('/entrar-no-jogo')
  })
})

describe('loginHref', () => {
  it('carries the current page', () => {
    expect(loginHref('/itens?categoria=perolas&q=a')).toBe(
      '/entrar?voltar=%2Fitens%3Fcategoria%3Dperolas%26q%3Da',
    )
  })

  it('needs no parameter for the home, or when the page is not a place to return to', () => {
    expect(loginHref('/')).toBe('/entrar')
    expect(loginHref('//evil.example')).toBe('/entrar')
  })

  it('adds the error of a login that failed', () => {
    expect(loginHref('/itens', 'limite')).toBe('/entrar?voltar=%2Fitens&erro=limite')
    expect(loginHref('/', 'limite')).toBe('/entrar?erro=limite')
  })
})

describe('landingPath', () => {
  it.each([
    ['/', 'buyer', '/'],
    ['/', 'seller', '/painel'],
    ['/', 'owner', '/painel'],
    ['/item/perola', 'seller', '/item/perola'],
    ['/painel/pedido/1187', 'owner', '/painel/pedido/1187'],
  ] as const)('from %s, the %s goes to %s', (from, role, to) => {
    expect(landingPath(from, role)).toBe(to)
  })
})

describe('loginErrorOf', () => {
  it.each([
    [{}, null],
    [{ erro: '' }, null],
    [{ erro: 'limite' }, 'limite'],
    [{ erro: 'senha' }, 'senha'],
    [{ erro: 'desativada' }, 'desativada'],
    // Better Auth adds its code to the address the failed login goes to.
    [{ erro: 'falhou', error: 'desativada' }, 'desativada'],
    [{ erro: 'falhou', error: 'access_denied' }, 'falhou'],
    [{ error: 'state_mismatch' }, 'falhou'],
    [{ erro: ['limite', 'senha'] }, 'falhou'],
  ])('%j is %s', (query, error) => expect(loginErrorOf(query)).toBe(error))
})
