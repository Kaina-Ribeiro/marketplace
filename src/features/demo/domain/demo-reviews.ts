// The reviews of the demo: the ratings drawn in the approved prototype (Main.dc.html, HomeCelular.dc.html and
// Catalogo.dc.html) as one review each, so every number on the screen can be read on the item's page. The
// people and most comments are made up; the first comments of the pearl and the kit are the artboards', where
// "Ana_Lua" stands for Rafa_OB: that is the demo buyer, who writes the own review in the demo. `pnpm seed` writes them with a
// delivered demo order each, and only demo mode shows them (features/reviews/server/queries.ts).

/** Average and count, by item slug. */
export const demoRatings: Record<string, readonly [average: number, count: number]> = {
  // The ranking, from the 1st to the 8th place.
  'cristais-pacote-com-1000': [4.9, 37],
  'perola-de-forca-nivel-4': [5, 21],
  'pet-golem-pequeno-3-estrelas': [4.8, 14],
  'coroa-de-estrelas-feminino': [4.9, 9],
  'super-faca-do-ronin': [4.9, 11],
  'pedra-de-fortalecimento-nivel-5': [4.9, 52],
  'bencao-celeste': [5, 8],
  'kit-ronin-feminino-completo': [5, 6],

  // The other cards, in the order of the showcase.
  'dama-do-orvalho-feminino': [4.9, 12],
  'perola-de-furia-nivel-3': [5, 7],
  'bau-de-cartao-do-grifo': [4.8, 15],
  'pet-brotinho-verde-3-estrelas': [5, 4],
  'guerreiro-rubro-masculino': [4.8, 9],
  'pedra-de-composicao-fenix-nivel-5': [4.9, 23],
  'pedra-do-brilho': [4.9, 18],
  // The prototype says 4,7, which 5 reviews cannot give.
  'super-estilingue-de-frutas': [4.8, 5],
  'mago-valente-feminino': [5, 6],
  'perola-de-furia-nivel-2': [4.9, 10],
  'bau-de-cartao-do-lobo-sombrio': [4.9, 11],
  'pocao-de-exp-nivel-4': [4.8, 20],
  'mascara-do-vento-masculino': [4.8, 4],
  'golem-mistico': [4.9, 8],
  'bau-de-cartao-do-rei-golem': [5, 26],
  'pedra-de-composicao-dragao-verde-nivel-5': [4.9, 19],
}

/** Who wrote them: buyers without a login. */
export const demoReviewers = [
  'Ana_Lua',
  'Lu.Neves',
  'CaioFenix',
  'Tiago22',
  'Duda',
  'xPedroGM',
  'Nanda',
  'LeoTiro',
  'Mika_OB',
  'Gui Rocha',
  'Juju.S2',
  'ViniBoom',
  'Carol',
  'Samuca',
  'Yas_Flor',
  'Matheus K',
  'Dandan',
  'RafaelaTT',
  'Kenji',
  'Isa',
  'BrunoOB10',
  'Lipe',
  'Helô',
  'Zeca_77',
  'Amandinha',
  'Otávio M',
].map((name, index) => ({ name, email: `avaliacao-${index + 1}@marketplace.test` }))

/** The first comments of the pearl and the kit, newest first, and how many days ago each was. */
const artboardDays = [2, 5, 7]
const artboardComments: Record<string, string[]> = {
  'perola-de-forca-nivel-4': [
    'Chegou no correio em poucos minutos. Recomendo.',
    'Primeira compra aqui. A Lumi respondeu rápido no chat.',
    'Pérola certinha, igual ao anúncio.',
  ],
  'kit-ronin-feminino-completo': [
    'Chegou no correio em poucos minutos. Recomendo.',
    'Primeira compra aqui. A Lumi respondeu rápido no chat.',
    'Vieram as 3 peças juntas, igual ao anúncio.',
  ],
}

/** What fits any item, with 5 stars. */
const comments = [
  'Rápido e sem complicação.',
  'Paguei o Pix e logo já estava no correio do jogo.',
  'Tudo certo, já é a terceira vez que compro.',
  'Atendimento muito bom no chat.',
  'Igual ao anúncio.',
  'Errei uma letra do nick e a Lumi corrigiu antes de enviar.',
  'Vou comprar de novo.',
  'Comprei de noite e chegou em menos de 10 minutos.',
  'Primeira vez que compro item de jogo e deu tudo certo.',
  'Preço justo e entrega rápida.',
  'Valeu a pena.',
  'Meu irmão indicou e gostei bastante.',
  'Recebi certinho no personagem.',
  'Só confirmei o nick e pronto.',
]
const fourStarComments = [
  'Demorou um pouco mais que o normal, mas chegou certinho.',
  'Tudo certo. Só queria mais unidades em estoque.',
  'Bom. Esperei uns vinte minutos.',
]

/** One review and the order it is of. */
export type DemoReview = {
  /** `orders.checkoutKey`: how the seed finds the order it wrote before. */
  checkoutKey: string
  itemSlug: string
  /** Index in `demoReviewers`. */
  reviewer: number
  stars: number
  comment: string | null
  minutesAgo: number
}

const DAY = 24 * 60

function reviewsOf(itemSlug: string, itemIndex: number): DemoReview[] {
  const [average, count] = demoRatings[itemSlug]!
  // Every review that is not 5 stars is 4: `fours` of them, spread over the list.
  const fours = 5 * count - Math.round(average * count)
  const fourAt = new Set(
    Array.from({ length: fours }, (_, index) => Math.floor(((index + 0.5) * count) / fours)),
  )
  const first = artboardComments[itemSlug] ?? []
  // Each item begins at another place of the lists, so neighbors do not say the same.
  const pool = comments.map((_, index) => comments[(index + itemIndex * 5) % comments.length]!)
  const fourPool = [...fourStarComments]

  return Array.from({ length: count }, (_, index) => {
    const isFour = fourAt.has(index)
    const talks = index % 3 !== 2
    const comment = first[index] ?? (talks ? (isFour ? fourPool : pool).shift() : undefined)
    const days = first[index]
      ? artboardDays[index]!
      : first.length > 0
        ? 9 + (index - first.length) * 4
        : 1 + (itemIndex % 5) + index * 4
    return {
      checkoutKey: `0d0c0a5e-0001-4000-8000-${String(itemIndex * 1000 + index).padStart(12, '0')}`,
      itemSlug,
      // The first names are the artboards'.
      reviewer: first[index] ? index : (itemIndex * 7 + index) % demoReviewers.length,
      stars: isFour ? 4 : 5,
      comment: comment ?? null,
      minutesAgo: days * DAY + ((index * 137 + itemIndex * 59) % 700),
    }
  })
}

/** Every review, item by item in the order of `demoRatings`, the newest first. Add new items at the end. */
export const demoReviews: DemoReview[] = Object.keys(demoRatings).flatMap(reviewsOf)
