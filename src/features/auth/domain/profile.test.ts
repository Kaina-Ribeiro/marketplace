// Unit tests for the e-mail a login stores: the real address only when the provider verified it.
import { describe, expect, it } from 'vitest'
import { loginEmail } from './profile'

describe('loginEmail', () => {
  it('keeps a verified address', () => {
    expect(loginEmail('discord', '42', 'ana@example.com', true)).toEqual({
      email: 'ana@example.com',
      emailVerified: true,
    })
  })

  it.each([
    ['an unverified address', 'ana@example.com', false],
    ['an address with no word about verification', 'ana@example.com', undefined],
    ['no address (a Discord account made with a phone)', null, true],
    ['no address at all', undefined, undefined],
  ])('replaces %s by a placeholder of that account', (_name, email, verified) => {
    expect(loginEmail('discord', '42', email, verified)).toEqual({
      email: 'discord-42@sem-email.invalid',
      emailVerified: false,
    })
  })

  it('never trusts a "verified" that is not exactly true', () => {
    expect(loginEmail('google', '7', 'ana@example.com', 'false').emailVerified).toBe(false)
  })
})
