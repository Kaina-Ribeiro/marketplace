// What the footer shows from the store settings: the legal line only with filled values, and a
// contact link only when it is a real web address.
import { describe, expect, it } from 'vitest'
import { copyrightYear, legalParts, safeExternalUrl } from './footer'

const empty = { legalName: null, legalTaxId: null, legalCity: null, legalEmail: null }

describe('legalParts', () => {
  it('lists the four values in the artboard order, with "CNPJ" before the number', () => {
    expect(
      legalParts({
        legalName: 'BAU ESTELAR COMERCIO DIGITAL LTDA',
        legalTaxId: '11.222.333/0001-81',
        legalCity: 'Rio de Janeiro',
        legalEmail: 'equipe@bauestelar.example',
      }),
    ).toEqual([
      'BAU ESTELAR COMERCIO DIGITAL LTDA',
      'CNPJ 11.222.333/0001-81',
      'Rio de Janeiro',
      'equipe@bauestelar.example',
    ])
  })

  it('skips the values that are empty', () => {
    expect(legalParts({ ...empty, legalName: 'Bel', legalEmail: 'a@b.com' })).toEqual([
      'Bel',
      'a@b.com',
    ])
    expect(legalParts({ ...empty, legalTaxId: ' 1/0001-00 ', legalCity: '  ' })).toEqual([
      'CNPJ 1/0001-00',
    ])
  })

  it('is empty when nothing is filled, so the line is not rendered', () => {
    expect(legalParts(empty)).toEqual([])
  })
})

describe('safeExternalUrl', () => {
  it('keeps http and https addresses', () => {
    expect(safeExternalUrl('https://wa.me/5521999999999')).toBe('https://wa.me/5521999999999')
    expect(safeExternalUrl(' http://discord.gg/abc ')).toBe('http://discord.gg/abc')
  })

  it('drops empty, malformed and script addresses', () => {
    for (const value of [
      null,
      undefined,
      '',
      '   ',
      'wa.me/123',
      'javascript:alert(1)',
      'data:,x',
    ]) {
      expect(safeExternalUrl(value)).toBeNull()
    }
  })
})

describe('copyrightYear', () => {
  it('uses the year in Brazil, not in UTC', () => {
    expect(copyrightYear(new Date('2026-12-02T12:00:00Z'))).toBe('2026')
    // 2027-01-01 01:30 UTC is still 2026-12-31 22:30 in São Paulo.
    expect(copyrightYear(new Date('2027-01-01T01:30:00Z'))).toBe('2026')
  })
})
