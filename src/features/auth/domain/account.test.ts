// Unit tests for what the header shows of the logged-in person.
import { describe, expect, it } from 'vitest'
import { accountSummary } from './account'

describe('accountSummary', () => {
  it('shows the name, its first letter and where the account is from', () => {
    expect(accountSummary('Rafa_OB', ['discord'])).toEqual({
      name: 'Rafa_OB',
      initial: 'R',
      source: 'Conta do Discord',
    })
    expect(accountSummary('ana', ['google'])).toEqual({
      name: 'ana',
      initial: 'A',
      source: 'Conta do Google',
    })
  })

  it('prefers Discord when both are linked, and names the demo account', () => {
    expect(accountSummary('Rafa', ['google', 'discord']).source).toBe('Conta do Discord')
    expect(accountSummary('Rafa', ['credential']).source).toBe('Conta de teste')
  })

  it('keeps an accent or an emoji whole in the letter', () => {
    expect(accountSummary('émile', ['discord']).initial).toBe('É')
    expect(accountSummary('🦊 raposa', ['discord']).initial).toBe('🦊')
  })
})
