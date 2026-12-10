// Unit tests of requireRole and of how a page or a server action answers a refusal.
import { describe, expect, it } from 'vitest'
import { redirectOf } from '@/test/request'
import { AccessError } from '../domain/access'
import { answerAccessError, requireRole } from './session'

const lumi = { id: 'lumi', name: 'Lumi', email: 'lumi@marketplace.test', role: 'seller' as const }

/** The error `run` throws. */
function thrownBy(run: () => unknown): unknown {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('nothing was thrown')
}

describe('requireRole', () => {
  it('returns the person when the role is in the list', () => {
    expect(requireRole(lumi, ['seller', 'owner'])).toBe(lumi)
  })

  it('throws 401 without a login', () => {
    const error = thrownBy(() => requireRole(null, ['buyer', 'seller', 'owner']))
    expect(error).toBeInstanceOf(AccessError)
    expect(error).toMatchObject({ status: 401 })
  })

  it('throws 403 with another role, and for everyone when the list is empty', () => {
    expect(thrownBy(() => requireRole(lumi, ['owner']))).toMatchObject({ status: 403 })
    expect(thrownBy(() => requireRole(lumi, []))).toMatchObject({ status: 403 })
  })
})

describe('answerAccessError', () => {
  it('sends a visitor to the login and back to the page', async () => {
    const answer = async () => answerAccessError(new AccessError(401), '/minhas-compras')
    expect(await redirectOf(answer())).toBe('/entrar?voltar=%2Fminhas-compras')
  })

  it('answers a forbidden page like one that does not exist', () => {
    const error = thrownBy(() => answerAccessError(new AccessError(403), '/painel'))
    expect(error).toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  })

  it('lets any other error through untouched', () => {
    const bug = new Error('a bug')
    expect(thrownBy(() => answerAccessError(bug, '/painel'))).toBe(bug)
  })
})
