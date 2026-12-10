// The three legal pages, with the words of Termos, Reembolso and Privacidade.dc.html, in the order of
// their tabs and of the footer.

/** One legal page: where it is and what its top says. */
export const legalPages = {
  terms: {
    path: '/termos',
    title: 'Termos de compra',
    lead: 'As regras para comprar no Baú Estelar.',
  },
  refund: {
    path: '/reembolso',
    title: 'Política de reembolso',
    lead: 'Quando o valor volta e como pedir.',
  },
  privacy: {
    path: '/privacidade',
    title: 'Privacidade',
    lead: 'Quais dados a loja guarda e para quê.',
  },
} as const

export type LegalPageName = keyof typeof legalPages

/** What a page without its text says [proposal]. */
export const NOT_PUBLISHED = 'Este texto ainda não foi publicado.'

/** The day, in Brazil, a text was saved: "3 de dezembro de 2026". */
export function savedDay(updatedAt: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(updatedAt)
}

/** The line under the title of the page. */
export const versionLine = (updatedAt: Date) => `Versão de ${savedDay(updatedAt)}`
