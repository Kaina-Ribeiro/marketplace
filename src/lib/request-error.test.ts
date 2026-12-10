// Unit tests of the log line of a failed request (audit 2026-12-09, O03).
import { describe, expect, it } from 'vitest'
import { requestErrorLine } from './request-error'

describe('requestErrorLine', () => {
  const where = { routePath: '/pedido/[number]', routeType: 'render' }

  it('names the method, the path, the route and the error', () => {
    const error = Object.assign(new Error('boom'), { digest: '123' })
    expect(requestErrorLine(error, { method: 'GET', path: '/pedido/1001' }, where)).toBe(
      '[request] GET /pedido/1001 failed in render /pedido/[number]: boom (digest 123)',
    )
  })

  it('leaves the query string out, and reads a thrown value that is not an Error', () => {
    expect(requestErrorLine('nope', { method: 'POST', path: '/busca?q=secret' }, where)).toBe(
      '[request] POST /busca failed in render /pedido/[number]: nope',
    )
  })
})
