// Saving a legal text (pure): what is stored of what the owner typed, and the words of each refusal.
import type { Read } from '@/lib/form-fields'
import { isEmptyLegalText, parseLegalText } from './legal-text'

/** About 20 pages of paper. */
export const MAX_LEGAL_TEXT_LENGTH = 50_000

/** Someone else saved the text while this page was open. */
export const TEXT_CHANGED =
  'Esse texto mudou enquanto você escrevia. Copie o seu, atualize a página e publique de novo.'

/** The texts are in the same row as the store's data, which is written first. */
export const NO_STORE_YET = 'Salve primeiro os dados da loja.'

/**
 * The text as it is stored: the same line breaks whatever the browser sends, no control characters, nothing
 * before or after. So the same words are always the same text, and saving them again is no new version.
 */
export function readLegalText(typed: string): Read<string> {
  const text = typed
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n\t]/gu, '')
    .replace(/^(?:[^\S\n]*\n)+/, '')
    .trimEnd()
  if (isEmptyLegalText(parseLegalText(text))) {
    return { error: 'Escreva o texto antes de publicar.' }
  }
  if (text.length > MAX_LEGAL_TEXT_LENGTH) {
    return { error: 'O texto vai até 50.000 letras. Deixe mais curto.' }
  }
  return { value: text }
}
