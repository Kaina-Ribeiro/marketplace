// The demo data of the approved prototype (the approved artboards, canvas version 88), written by
// `pnpm seed` (../server/seed.ts). Pure data: tests and later tasks read the same lists. Names,
// prices, qualities, levels, stock and attributes are the prototype's exact words; the few values
// the prototype does not show are marked [proposal] and listed in the PR of task 1.3.
import type { AppEnv } from '@/lib/env'
import { demoLegalTexts } from './demo-legal-texts'

/** Item quality, as in `items.quality`. */
export type DemoQuality = 'common' | 'rare' | 'excellent' | 'epic'

/** One attribute line of the item page, as in `items.attributes`. */
export type DemoAttribute = { label: string; value: string }

/**
 * A demo image: a file name inside `assets/demo/` (drawn by `pnpm demo:art`). The seed stores it
 * through saveImage().
 */
export type DemoImage = string

export type DemoCategory = {
  slug: string
  name: string
  /** The icon the home's category row shows; `null` while none is approved ("Roupas"). */
  icon: DemoImage | null
}

export type DemoItem = {
  slug: string
  name: string
  categorySlug: string
  quality: DemoQuality
  level: number | null
  attributes: DemoAttribute[]
  saleUnit: string | null
  priceCents: number
  stock: number
  image: DemoImage | null
  active: boolean
  rankingPosition: number | null
}

export type DemoKitPiece = { slug: string; role: 'outfit' | 'hat' | 'weapon' }

export type DemoKit = Omit<DemoItem, 'stock'> & { pieces: DemoKitPiece[] }

export type DemoUser = {
  name: string
  email: string
  role: 'buyer' | 'seller' | 'owner'
}

/**
 * "Em estoque" without a number on the card: the prototype never says how many [proposal].
 * Above any "Restam N" the cards show, so these items read as plenty in stock.
 */
export const IN_STOCK = 100

/** The one game server of v1. */
export const demoGameServer = { slug: 'orbelia-classico', name: 'Orbelia Clássico' } as const

/** The three accounts, one per role. Lumi's is linked to the seller profile. */
export const demoUsers: DemoUser[] = [
  // The owner is "a Bel" in the product spec; the prototype shows no owner name [proposal].
  { name: 'Bel', email: 'dona@marketplace.test', role: 'owner' },
  { name: 'Lumi', email: 'lumi@marketplace.test', role: 'seller' },
  // The buyer logged in on "Minhas compras".
  { name: 'Rafa_OB', email: 'comprador@marketplace.test', role: 'buyer' },
]

/** Who bought the demo orders; the nick is the account's name, as in the artboards. */
export const demoBuyer = { email: 'comprador@marketplace.test', nick: 'Rafa_OB' } as const

/** The seller of every demo item, and the e-mail of the account linked to it. */
export const demoSeller = { name: 'Lumi', userEmail: 'lumi@marketplace.test' } as const

/**
 * The 9 categories of the home's category row, in its order, with the icon each one shows,
 * plus "Roupas", which has no approved icon and stays hidden without active items.
 */
export const demoCategories: DemoCategory[] = [
  { slug: 'cristais', name: 'Cristais', icon: 'cristais.webp' },
  { slug: 'perolas', name: 'Pérolas', icon: 'perola-de-forca-nivel-4.webp' },
  { slug: 'pets', name: 'Pets', icon: 'pet-golem-pequeno.webp' },
  { slug: 'figuras', name: 'Figuras', icon: 'coroa-de-estrelas.webp' },
  { slug: 'armas', name: 'Armas', icon: 'super-faca-do-ronin.webp' },
  { slug: 'pedras', name: 'Pedras', icon: 'pedra-de-fortalecimento.webp' },
  { slug: 'evolucao', name: 'Evolução', icon: 'bencao-celeste.webp' },
  { slug: 'cartas', name: 'Cartas', icon: 'categoria-cartas.webp' },
  { slug: 'kits', name: 'Kits', icon: 'kit-ronin.webp' },
  { slug: 'roupas', name: 'Roupas', icon: null },
]

const type = (value: string): DemoAttribute => ({ label: 'Tipo', value })
const figure = (who: 'feminino' | 'masculino'): DemoAttribute[] => [
  type('Figura'),
  { label: 'Para', value: `personagem ${who}` },
]
const damagePearl: DemoAttribute[] = [type('Pérola'), { label: 'Efeito', value: 'aumenta o dano' }]

/** Defaults of a showcase item; each entry below overrides what it shows. */
const item = (
  values: Pick<
    DemoItem,
    'slug' | 'name' | 'categorySlug' | 'quality' | 'priceCents' | 'stock' | 'image' | 'attributes'
  > &
    Partial<DemoItem>,
): DemoItem => ({
  level: null,
  saleUnit: null,
  active: true,
  rankingPosition: null,
  ...values,
})

/**
 * The 23 items of the showcase ("Itens à venda"), in its order; with the kit they are the
 * "24 itens à venda". `level` is the card's "Nv." and the tooltip's "Nível"; `saleUnit` is set
 * only where the prototype shows one ("Por unidade", "por pacote"). `rankingPosition` is the
 * place in "Mais vendidos".
 */
export const demoShowcaseItems: DemoItem[] = [
  item({
    slug: 'dama-do-orvalho-feminino',
    name: 'Dama do Orvalho (feminino)',
    categorySlug: 'figuras',
    quality: 'excellent',
    priceCents: 1500,
    stock: 2,
    image: 'dama-do-orvalho.webp',
    attributes: figure('feminino'),
  }),
  item({
    slug: 'perola-de-furia-nivel-3',
    name: 'Pérola de Fúria nível 3',
    categorySlug: 'perolas',
    quality: 'epic',
    level: 3,
    priceCents: 1200,
    stock: 1,
    image: 'perola-de-furia-nivel-3.webp',
    attributes: damagePearl,
  }),
  item({
    slug: 'bau-de-cartao-do-grifo',
    name: 'Baú de Cartão do Grifo',
    categorySlug: 'cartas',
    quality: 'common',
    saleUnit: 'unidade',
    priceCents: 4,
    stock: IN_STOCK,
    image: 'bau-de-cartao-do-grifo.webp',
    attributes: [type('Baú de cartão')],
  }),
  item({
    slug: 'pet-brotinho-verde-3-estrelas',
    name: 'Pet Brotinho Verde, 3 estrelas',
    categorySlug: 'pets',
    quality: 'rare',
    priceCents: 2500,
    stock: 1,
    image: 'pet-brotinho-verde.webp',
    attributes: [type('Pet'), { label: 'Estrelas', value: '3' }],
  }),
  item({
    slug: 'guerreiro-rubro-masculino',
    name: 'Guerreiro Rubro (masculino)',
    categorySlug: 'figuras',
    quality: 'rare',
    priceCents: 800,
    stock: 2,
    image: 'guerreiro-rubro.webp',
    attributes: figure('masculino'),
  }),
  item({
    slug: 'pedra-de-composicao-fenix-nivel-5',
    name: 'Pedra de Composição Fênix nível 5',
    categorySlug: 'pedras',
    quality: 'rare',
    level: 5,
    saleUnit: 'unidade',
    priceCents: 10,
    stock: IN_STOCK,
    image: 'pedra-de-composicao-fenix.webp',
    attributes: [type('Pedra de composição')],
  }),
  item({
    slug: 'pedra-do-brilho',
    name: 'Pedra do Brilho',
    categorySlug: 'evolucao',
    quality: 'rare',
    priceCents: 200,
    stock: IN_STOCK,
    image: 'pedra-do-brilho.webp',
    attributes: [type('Evolução')],
  }),
  item({
    slug: 'super-estilingue-de-frutas',
    name: 'Super Estilingue de Frutas',
    categorySlug: 'armas',
    quality: 'rare',
    priceCents: 700,
    stock: 1,
    image: 'super-estilingue-de-frutas.webp',
    attributes: [type('Arma'), { label: 'Duração', value: '7 dias, não renovável' }],
  }),
  item({
    slug: 'mago-valente-feminino',
    name: 'Mago Valente (feminino)',
    categorySlug: 'figuras',
    quality: 'excellent',
    priceCents: 1200,
    stock: 3,
    image: 'mago-valente.webp',
    attributes: figure('feminino'),
  }),
  item({
    slug: 'perola-de-furia-nivel-2',
    name: 'Pérola de Fúria nível 2',
    categorySlug: 'perolas',
    quality: 'excellent',
    level: 2,
    priceCents: 900,
    stock: 1,
    image: 'perola-de-furia-nivel-2.webp',
    attributes: damagePearl,
  }),
  item({
    slug: 'bau-de-cartao-do-lobo-sombrio',
    name: 'Baú de Cartão do Lobo Sombrio',
    categorySlug: 'cartas',
    quality: 'common',
    saleUnit: 'unidade',
    priceCents: 2,
    stock: IN_STOCK,
    image: 'bau-de-cartao-do-lobo-sombrio.webp',
    attributes: [type('Baú de cartão')],
  }),
  item({
    slug: 'pocao-de-exp-nivel-4',
    name: 'Poção de EXP nível 4',
    categorySlug: 'evolucao',
    quality: 'common',
    level: 4,
    priceCents: 50,
    stock: IN_STOCK,
    image: 'pocao-de-exp.webp',
    attributes: [type('Evolução')],
  }),
  item({
    slug: 'mascara-do-vento-masculino',
    name: 'Máscara do Vento (masculino)',
    categorySlug: 'figuras',
    quality: 'rare',
    priceCents: 1000,
    stock: 1,
    image: 'mascara-do-vento.webp',
    attributes: figure('masculino'),
  }),
  item({
    slug: 'golem-mistico',
    name: 'Golem Místico',
    categorySlug: 'figuras',
    quality: 'common',
    priceCents: 500,
    stock: 2,
    image: 'golem-mistico.webp',
    attributes: [type('Figura')],
  }),
  item({
    slug: 'bau-de-cartao-do-rei-golem',
    name: 'Baú de Cartão do Rei Golem',
    categorySlug: 'cartas',
    quality: 'common',
    saleUnit: 'unidade',
    priceCents: 2,
    stock: IN_STOCK,
    image: 'bau-de-cartao-do-rei-golem.webp',
    attributes: [type('Baú de cartão')],
  }),
  item({
    slug: 'pedra-de-composicao-dragao-verde-nivel-5',
    name: 'Pedra de Composição Dragão Verde nível 5',
    categorySlug: 'pedras',
    quality: 'rare',
    level: 5,
    saleUnit: 'unidade',
    priceCents: 10,
    stock: IN_STOCK,
    image: 'pedra-de-composicao-dragao-verde.webp',
    attributes: [type('Pedra de composição')],
  }),
  item({
    slug: 'perola-de-forca-nivel-4',
    name: 'Pérola de Força nível 4',
    categorySlug: 'perolas',
    quality: 'excellent',
    level: 4,
    saleUnit: 'unidade',
    priceCents: 1800,
    stock: 3,
    image: 'perola-de-forca-nivel-4.webp',
    attributes: damagePearl,
    rankingPosition: 2,
  }),
  item({
    slug: 'pet-golem-pequeno-3-estrelas',
    name: 'Pet Golem Pequeno, 3 estrelas',
    categorySlug: 'pets',
    quality: 'rare',
    priceCents: 2000,
    stock: 1,
    image: 'pet-golem-pequeno.webp',
    attributes: [type('Pet'), { label: 'Estrelas', value: '3' }, { label: 'HP', value: '2.708' }],
    rankingPosition: 3,
  }),
  item({
    slug: 'coroa-de-estrelas-feminino',
    name: 'Coroa de Estrelas (feminino)',
    categorySlug: 'figuras',
    quality: 'excellent',
    priceCents: 1500,
    stock: 2,
    image: 'coroa-de-estrelas.webp',
    attributes: [
      type('Figura (chapéu)'),
      { label: 'Ataque', value: '5' },
      { label: 'Defesa', value: '5' },
      { label: 'Agilidade', value: '5' },
      { label: 'Sorte', value: '5' },
    ],
    rankingPosition: 4,
  }),
  item({
    slug: 'cristais-pacote-com-1000',
    name: 'Cristais, pacote com 1.000',
    categorySlug: 'cristais',
    quality: 'common',
    saleUnit: 'pacote com 1.000',
    priceCents: 600,
    stock: IN_STOCK,
    image: 'cristais.webp',
    attributes: [type('Moeda do jogo'), { label: 'Quantidade', value: '1.000' }],
    rankingPosition: 1,
  }),
  item({
    // Also the kit's Arma: sold alone with the same stock.
    slug: 'super-faca-do-ronin',
    name: 'Super Faca do Ronin',
    categorySlug: 'armas',
    quality: 'epic',
    priceCents: 3000,
    stock: 1,
    image: 'super-faca-do-ronin.webp',
    attributes: [type('Arma'), { label: 'Dano', value: '1.181' }],
    rankingPosition: 5,
  }),
  item({
    slug: 'pedra-de-fortalecimento-nivel-5',
    name: 'Pedra de fortalecimento nível 5',
    categorySlug: 'pedras',
    quality: 'rare',
    level: 5,
    priceCents: 250,
    stock: IN_STOCK,
    image: 'pedra-de-fortalecimento.webp',
    attributes: [type('Pedra'), { label: 'Uso', value: 'fortalecer equipamento' }],
    rankingPosition: 6,
  }),
  item({
    slug: 'bencao-celeste',
    name: 'Bênção Celeste',
    categorySlug: 'evolucao',
    quality: 'excellent',
    priceCents: 990,
    stock: 1,
    image: 'bencao-celeste.webp',
    attributes: [type('Evolução'), { label: 'Uso', value: 'evoluir equipamento' }],
    rankingPosition: 7,
  }),
]

/**
 * The kit's Roupa and Chapéu: hidden items (a product decision puts them in "Roupas") until the store
 * sends their real price (product spec, question 26). The prototype only calls them "Roupa" and
 * "Chapéu": the names are [proposal], R$ 30,00 is invented for the demo (with the Super Faca's
 * R$ 30,00 they add up to the "Separado R$ 90,00"), and there is no art for them yet.
 */
export const demoKitOnlyPieces: DemoItem[] = [
  item({
    slug: 'roupa-ronin-feminino',
    name: 'Roupa Ronin (feminino)',
    categorySlug: 'roupas',
    quality: 'epic',
    priceCents: 3000,
    stock: 1,
    image: null,
    active: false,
    attributes: [type('Roupa'), { label: 'Personagem', value: 'feminino' }],
  }),
  item({
    slug: 'chapeu-ronin-feminino',
    name: 'Chapéu Ronin (feminino)',
    categorySlug: 'roupas',
    quality: 'epic',
    priceCents: 3000,
    stock: 1,
    image: null,
    active: false,
    attributes: [type('Chapéu'), { label: 'Personagem', value: 'feminino' }],
  }),
]

/** Every demo row of kind `item`: the showcase items, then the kit-only pieces. */
export const demoItems: DemoItem[] = [...demoShowcaseItems, ...demoKitOnlyPieces]

/**
 * "Kit Ronin Feminino Completo": R$ 69,99, "Separado R$ 90,00", "Resta 1". No stock of its own
 *: what is left is the lowest stock among the pieces.
 */
export const demoKit: DemoKit = {
  slug: 'kit-ronin-feminino-completo',
  name: 'Kit Ronin Feminino Completo',
  categorySlug: 'kits',
  quality: 'epic',
  level: null,
  attributes: [type('Kit')],
  saleUnit: null,
  priceCents: 6999,
  image: 'kit-ronin.webp',
  active: true,
  rankingPosition: 8,
  pieces: [
    { slug: 'roupa-ronin-feminino', role: 'outfit' },
    { slug: 'chapeu-ronin-feminino', role: 'hat' },
    { slug: 'super-faca-do-ronin', role: 'weapon' },
  ],
}

/** `orders.provider` of the demo orders: nobody paid them. Their reviews show only in demo mode. */
export const DEMO_PROVIDER = 'demo'

/** An order of the demo buyer. Its price, seller and stock list come from the seeded item. */
export type DemoOrder = {
  /** `orders.checkoutKey`: how the seed finds the order it wrote before. Never change one. */
  checkoutKey: string
  itemSlug: string
  quantity: number
  status: 'paid' | 'shipped' | 'delivered'
  /** How long before the seed ran it was paid. The next steps follow after `demoOrderSteps`. */
  paidMinutesAgo: number
}

const DAY = 24 * 60

/**
 * The three purchases of the `Compras` artboard, oldest first, plus one that is only paid, which the
 * `Pedido` artboard also draws [proposal: its item]. The numbers are not the artboard's (0961, 1042,
 * 1187): they come from the sequence, or a real order would one day get the same one. No demo order
 * holds stock: the demo stock is what the artboards show.
 */
export const demoOrders: DemoOrder[] = [
  {
    checkoutKey: '0d0c0a5e-0000-4000-8000-000000000001',
    itemSlug: 'kit-ronin-feminino-completo',
    quantity: 1,
    status: 'delivered',
    paidMinutesAgo: 36 * DAY,
  },
  {
    checkoutKey: '0d0c0a5e-0000-4000-8000-000000000002',
    itemSlug: 'cristais-pacote-com-1000',
    quantity: 5,
    status: 'delivered',
    paidMinutesAgo: 21 * DAY,
  },
  {
    checkoutKey: '0d0c0a5e-0000-4000-8000-000000000003',
    itemSlug: 'pedra-de-fortalecimento-nivel-5',
    quantity: 10,
    status: 'paid',
    paidMinutesAgo: 12,
  },
  {
    checkoutKey: '0d0c0a5e-0000-4000-8000-000000000004',
    itemSlug: 'perola-de-forca-nivel-4',
    quantity: 1,
    status: 'shipped',
    paidMinutesAgo: 9,
  },
]

/** The artboard's times (14:02, 14:09, 14:11), in minutes after the payment, and what Lumi writes. */
export const demoOrderSteps = {
  paid: { after: 0, reply: 'Pix aprovado! Enviando no correio agora.' },
  shipped: { after: 7, reply: 'Pronto, já está no correio. Confere aí?' },
  delivered: { after: 9, reply: null },
} as const

/**
 * The single `settings` row: the defaults chosen for the demo store (product decisions).
 * The WhatsApp and Discord links start empty. The legal texts are the
 * prototype's provisional ones; the version of the terms lets people buy in local and staging.
 */
export const demoSettings = {
  minOrderCents: 500,
  pixExpiryMinutes: 15,
  autoConfirmDays: 3,
  deliveryMinutes: 30,
  opensAtHour: 9,
  closesAtHour: 23,
  whatsappUrl: null,
  discordUrl: null,
  legalName: 'BAU ESTELAR COMERCIO DIGITAL LTDA',
  legalTaxId: '11.222.333/0001-81',
  legalCity: 'Rio de Janeiro',
  legalEmail: 'equipe@bauestelar.example',
  termsVersion: 1,
  ...demoLegalTexts,
} as const

/** Throws unless demo data may be written here: never in production. */
export function assertCanSeed(appEnv: AppEnv): void {
  if (appEnv === 'production') {
    throw new Error('The demo seed never runs in production (APP_ENV=production).')
  }
}
