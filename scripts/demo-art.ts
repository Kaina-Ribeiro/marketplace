// `pnpm demo:art`: draws the made-up item art of the demo seed (assets/demo/*.webp) and the home's
// small badge (src/features/home/assets/cristais.webp) from simple SVG shapes. Every picture is
// original: a glyph per kind of item (pearl, gem, pet, figure, sword…) in the item's own colour.
// The files are committed; run this again only after changing a drawing below.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

type Kind =
  | 'pearl'
  | 'gem'
  | 'pet'
  | 'figure'
  | 'sword'
  | 'sling'
  | 'card'
  | 'potion'
  | 'crown'
  | 'crystals'
  | 'chest'
  | 'wings'
  | 'golem'
  | 'mask'

/** A drawing: the kind of glyph and its main and light colours. */
type Art = { file: string; kind: Kind; main: string; light: string }

const arts: Art[] = [
  { file: 'dama-do-orvalho', kind: 'figure', main: '#d9468f', light: '#ffc2e0' },
  { file: 'perola-de-furia-nivel-3', kind: 'pearl', main: '#c2302f', light: '#ffb1a8' },
  { file: 'bau-de-cartao-do-grifo', kind: 'card', main: '#c58a12', light: '#ffe08a' },
  { file: 'pet-brotinho-verde', kind: 'pet', main: '#3c9a3f', light: '#b8f0a0' },
  { file: 'guerreiro-rubro', kind: 'figure', main: '#b3261e', light: '#ffab91' },
  { file: 'pedra-de-composicao-fenix', kind: 'gem', main: '#e0661b', light: '#ffd29a' },
  { file: 'pedra-do-brilho', kind: 'gem', main: '#1f9fb8', light: '#a8f0ff' },
  { file: 'super-estilingue-de-frutas', kind: 'sling', main: '#8a5a2b', light: '#ffd27a' },
  { file: 'mago-valente', kind: 'figure', main: '#6a3fc1', light: '#d6c2ff' },
  { file: 'perola-de-furia-nivel-2', kind: 'pearl', main: '#d4553a', light: '#ffd0c2' },
  { file: 'bau-de-cartao-do-lobo-sombrio', kind: 'card', main: '#4b5668', light: '#c9d3e3' },
  { file: 'pocao-de-exp', kind: 'potion', main: '#2f6fdb', light: '#b5d0ff' },
  { file: 'mascara-do-vento', kind: 'mask', main: '#16877a', light: '#a6f0e4' },
  { file: 'golem-mistico', kind: 'golem', main: '#6c5a9e', light: '#d3c8f5' },
  { file: 'bau-de-cartao-do-rei-golem', kind: 'card', main: '#8b5a2b', light: '#f0c98f' },
  { file: 'pedra-de-composicao-dragao-verde', kind: 'gem', main: '#2b8a3e', light: '#b2f2bb' },
  { file: 'perola-de-forca-nivel-4', kind: 'pearl', main: '#2a62c9', light: '#bcd4ff' },
  { file: 'pet-golem-pequeno', kind: 'golem', main: '#5b7a99', light: '#cfe2f3' },
  { file: 'coroa-de-estrelas', kind: 'crown', main: '#d19a00', light: '#fff0a6' },
  { file: 'cristais', kind: 'crystals', main: '#1c8fd1', light: '#b6ecff' },
  { file: 'super-faca-do-ronin', kind: 'sword', main: '#5d6b7a', light: '#e3ecf5' },
  { file: 'pedra-de-fortalecimento', kind: 'gem', main: '#c7791a', light: '#ffe0a3' },
  { file: 'bencao-celeste', kind: 'wings', main: '#d6a800', light: '#fff6c4' },
  { file: 'kit-ronin', kind: 'chest', main: '#7b3fa0', light: '#e7c8ff' },
  { file: 'categoria-cartas', kind: 'card', main: '#3f51b5', light: '#c5cae9' },
]

const OUTLINE = '#2a2233'

/** The glyph of one kind, on a 320 × 320 canvas, with gradients `m` (main) and `l` (light). */
function glyph(kind: Kind): string {
  const line = (width = 8) =>
    `stroke="${OUTLINE}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`
  const stroke = line()
  switch (kind) {
    case 'pearl':
      return `<circle cx="160" cy="165" r="92" fill="url(#m)" ${stroke}/>
        <circle cx="128" cy="130" r="30" fill="#fff" opacity=".55"/>
        <circle cx="200" cy="205" r="14" fill="#fff" opacity=".25"/>`
    case 'gem':
      return `<path d="M160 52 L252 120 L222 250 L98 250 L68 120 Z" fill="url(#m)" ${stroke}/>
        <path d="M160 52 L190 120 L160 250 L130 120 Z" fill="url(#l)" opacity=".7"/>
        <path d="M68 120 L252 120" ${stroke} fill="none"/>`
    case 'crystals':
      return `<path d="M110 260 L86 150 L120 90 L146 150 L134 260 Z" fill="url(#m)" ${stroke}/>
        <path d="M150 262 L138 120 L170 48 L202 120 L190 262 Z" fill="url(#l)" ${stroke}/>
        <path d="M196 262 L196 160 L226 110 L250 166 L232 262 Z" fill="url(#m)" ${stroke}/>`
    case 'pet':
      return `<ellipse cx="160" cy="190" rx="100" ry="82" fill="url(#m)" ${stroke}/>
        <path d="M150 110 C140 70 170 50 186 60 C170 74 168 92 172 112" fill="url(#l)" ${stroke}/>
        <circle cx="126" cy="180" r="16" fill="${OUTLINE}"/><circle cx="194" cy="180" r="16" fill="${OUTLINE}"/>
        <circle cx="131" cy="174" r="5" fill="#fff"/><circle cx="199" cy="174" r="5" fill="#fff"/>
        <path d="M144 216 Q160 230 176 216" fill="none" ${stroke}/>`
    case 'golem':
      return `<rect x="72" y="92" width="176" height="170" rx="40" fill="url(#m)" ${stroke}/>
        <rect x="100" y="60" width="120" height="54" rx="20" fill="url(#l)" ${stroke}/>
        <rect x="112" y="150" width="30" height="24" rx="8" fill="#fff6a8"/>
        <rect x="178" y="150" width="30" height="24" rx="8" fill="#fff6a8"/>
        <path d="M120 214 L200 214" ${stroke} fill="none"/>`
    case 'figure':
      return `<path d="M64 270 C70 200 110 178 160 178 C210 178 250 200 256 270 Z" fill="url(#m)" ${stroke}/>
        <circle cx="160" cy="120" r="56" fill="#ffd9b8" ${stroke}/>
        <path d="M104 112 C104 56 216 56 216 112 C196 92 124 92 104 112 Z" fill="url(#l)" ${stroke}/>`
    case 'mask':
      return `<path d="M60 120 C60 80 260 80 260 120 C260 210 210 250 160 250 C110 250 60 210 60 120 Z" fill="url(#m)" ${stroke}/>
        <path d="M100 140 Q125 118 150 140 Q125 160 100 140 Z" fill="${OUTLINE}"/>
        <path d="M170 140 Q195 118 220 140 Q195 160 170 140 Z" fill="${OUTLINE}"/>
        <path d="M120 200 Q160 222 200 200" fill="none" stroke="url(#l)" stroke-width="10" stroke-linecap="round"/>`
    case 'sword':
      return `<path d="M228 50 L256 64 L150 196 L130 180 Z" fill="url(#l)" ${stroke}/>
        <path d="M96 168 L170 236" ${line(22)} fill="none"/>
        <path d="M96 168 L170 236" stroke="url(#m)" stroke-width="10" stroke-linecap="round" fill="none"/>
        <path d="M120 214 L78 256" ${line(26)} fill="none"/>
        <path d="M120 214 L78 256" stroke="url(#m)" stroke-width="14" stroke-linecap="round" fill="none"/>`
    case 'sling':
      return `<path d="M160 270 L160 180 M160 180 L104 90 M160 180 L216 90" ${line(30)} fill="none"/>
        <path d="M160 270 L160 180 M160 180 L104 90 M160 180 L216 90" stroke="url(#m)" stroke-width="18" stroke-linecap="round" fill="none"/>
        <path d="M104 90 Q160 150 216 90" fill="none" stroke="${OUTLINE}" stroke-width="6"/>
        <circle cx="160" cy="118" r="26" fill="#e8443a" ${stroke}/>
        <path d="M160 92 C164 80 174 76 182 78" fill="none" stroke="#3c9a3f" stroke-width="8" stroke-linecap="round"/>`
    case 'card':
      return `<rect x="88" y="54" width="144" height="208" rx="18" fill="url(#m)" ${stroke}/>
        <rect x="108" y="76" width="104" height="164" rx="10" fill="url(#l)" opacity=".85"/>
        <path d="M160 112 L172 146 L208 146 L179 166 L190 200 L160 180 L130 200 L141 166 L112 146 L148 146 Z" fill="#fff" ${line(5)}/>`
    case 'potion':
      return `<path d="M136 60 L184 60 L184 116 C228 134 250 170 244 210 C236 254 200 270 160 270 C120 270 84 254 76 210 C70 170 92 134 136 116 Z" fill="#eef4ff" ${stroke}/>
        <path d="M86 190 C110 176 210 176 234 190 C232 240 200 260 160 260 C120 260 88 240 86 190 Z" fill="url(#m)"/>
        <rect x="128" y="44" width="64" height="26" rx="8" fill="#a0673a" ${stroke}/>
        <circle cx="128" cy="214" r="10" fill="#fff" opacity=".6"/>`
    case 'crown':
      return `<path d="M64 236 L80 104 L128 160 L160 84 L192 160 L240 104 L256 236 Z" fill="url(#m)" ${stroke}/>
        <rect x="64" y="226" width="192" height="34" rx="10" fill="url(#l)" ${stroke}/>
        <circle cx="160" cy="200" r="16" fill="#e8443a" ${line(5)}/>`
    case 'chest':
      return `<path d="M58 150 C58 90 262 90 262 150 Z" fill="url(#l)" ${stroke}/>
        <rect x="58" y="150" width="204" height="110" rx="14" fill="url(#m)" ${stroke}/>
        <rect x="140" y="140" width="40" height="52" rx="8" fill="#ffd24a" ${line(6)}/>`
    case 'wings':
      return `<path d="M156 170 C120 90 60 80 40 110 C70 120 60 150 90 160 C70 180 90 210 120 200 C120 220 140 220 156 200 Z" fill="url(#l)" ${stroke}/>
        <path d="M164 170 C200 90 260 80 280 110 C250 120 260 150 230 160 C250 180 230 210 200 200 C200 220 180 220 164 200 Z" fill="url(#l)" ${stroke}/>
        <circle cx="160" cy="176" r="34" fill="url(#m)" ${stroke}/>`
  }
}

function svg({ kind, main, light }: Art): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
  <defs>
    <linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${main}"/></linearGradient>
    <linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${light}"/></linearGradient>
  </defs>
  <ellipse cx="160" cy="282" rx="100" ry="14" fill="${OUTLINE}" opacity=".14"/>
  ${glyph(kind)}
</svg>`
}

const folder = fileURLToPath(new URL('../assets/demo/', import.meta.url))
mkdirSync(folder, { recursive: true })
for (const art of arts) {
  const file = `${folder}${art.file}.webp`
  writeFileSync(
    file,
    await sharp(Buffer.from(svg(art)))
      .webp({ quality: 90 })
      .toBuffer(),
  )
  console.log(`wrote assets/demo/${art.file}.webp`)
}

// The home's small "Cristais, 5 pacotes" badge (138 × 138, imported by HomeHero).
const badge = arts.find((art) => art.file === 'cristais')!
const badgeFile = fileURLToPath(
  new URL('../src/features/home/assets/cristais.webp', import.meta.url),
)
writeFileSync(
  badgeFile,
  await sharp(Buffer.from(svg(badge)))
    .resize(138, 138)
    .webp({ quality: 90 })
    .toBuffer(),
)
console.log('wrote src/features/home/assets/cristais.webp')
