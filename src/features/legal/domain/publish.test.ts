// What is stored of a legal text the owner typed.
import { describe, expect, it } from 'vitest'
import { demoLegalTexts } from '@/features/demo/domain/demo-legal-texts'
import { MAX_LEGAL_TEXT_LENGTH, readLegalText } from './publish'

describe('readLegalText', () => {
  it('is the same text with the line breaks of any browser, and with lines around it', () => {
    expect(readLegalText('\r\n  \r\n## Pix\r\n\r\nNa hora.\r\n\r\n')).toEqual({
      value: '## Pix\n\nNa hora.',
    })
    expect(readLegalText('## Pix\r\rNa hora.')).toEqual({ value: '## Pix\n\nNa hora.' })
  })

  it('drops characters that no one typed, and keeps tabs, accents and emoji', () => {
    expect(readLegalText('a\u0000b\u0008\tção 🫘')).toEqual({ value: 'ab\tção 🫘' })
  })

  it('keeps the texts of the store as they are', () => {
    for (const text of [
      demoLegalTexts.termsText,
      demoLegalTexts.refundText,
      demoLegalTexts.privacyText,
    ]) {
      expect(readLegalText(text)).toEqual({ value: text.trim() })
    }
  })

  it('refuses an empty text, which would leave the store without terms', () => {
    for (const typed of ['', ' \r\n\t ', '\u0000']) {
      expect(readLegalText(typed)).toEqual({ error: 'Escreva o texto antes de publicar.' })
    }
  })

  it('has a limit', () => {
    expect(readLegalText('a'.repeat(MAX_LEGAL_TEXT_LENGTH))).toHaveProperty('value')
    expect(readLegalText('a'.repeat(MAX_LEGAL_TEXT_LENGTH + 1))).toEqual({
      error: 'O texto vai até 50.000 letras. Deixe mais curto.',
    })
  })
})
