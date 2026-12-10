'use server'

// What the screen "Textos" calls. Who may write is decided in ./publish-text.ts.
import 'server-only'

import { refresh } from 'next/cache'
import { z } from 'zod'
import { answerAccessError, getCurrentUser } from '@/features/auth/server/session'
import { publishText, type PublishedText } from './publish-text'

/** What the screen shows after it was sent: the text is on the site, or the sentence under it. */
export type TextAnswer = { saved: PublishedText } | { error: string }

/** The fields the page fills in by itself. A wrong one never comes from the page: it is an error. */
const hidden = z.object({
  pagina: z.enum(['terms', 'refund', 'privacy']),
  versao: z.union([
    z.literal('').transform(() => null),
    z
      .string()
      .regex(/^\d{1,9}$/)
      .transform(Number),
  ]),
})

/**
 * "Salvar texto". Fields: `pagina` (`terms`, `refund` or `privacy`), `versao` (the version the page was
 * opened with, or empty while there was none) and `texto` (Markdown).
 */
export async function submitText(
  _previous: TextAnswer | null,
  data: FormData,
): Promise<TextAnswer> {
  const { pagina, versao } = hidden.parse({
    pagina: data.get('pagina'),
    versao: data.get('versao'),
  })
  const typed = data.get('texto')
  const draft = { text: typeof typed === 'string' ? typed : '', seenVersion: versao }
  const result = await publishText(await getCurrentUser(), pagina, draft).catch((error: unknown) =>
    answerAccessError(error, '/painel'),
  )
  if ('error' in result) return result
  refresh()
  return { saved: result }
}
