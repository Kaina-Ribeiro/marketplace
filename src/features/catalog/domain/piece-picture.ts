// The picture of a kit's piece, on the site and on the panel's letter. A piece without a picture of its own
// (the demo's Roupa and Chapéu) shows its cut of the kit's picture, as the artboards do [proposal of task 1.5].
import type { PieceRole } from './card'

/** The addresses of a stored picture. */
type Picture = { thumb: string; full: string }

/** The inline style of a slot's well. */
export type Well = {
  backgroundColor?: string
  backgroundImage?: string
  backgroundRepeat?: string
  backgroundSize?: string
  backgroundPosition?: string
}

/** Where each piece sits in the kit picture (Main.dc.html): background size and position. */
const KIT_CUT: Record<PieceRole, { size: string; position: string }> = {
  outfit: { size: '300%', position: '30% 70%' },
  hat: { size: '320%', position: '33% 8%' },
  weapon: { size: 'cover', position: 'center' },
}

const well = (url: string, { size, position }: { size: string; position: string }): Well => ({
  backgroundColor: '#000',
  backgroundImage: `url(${url})`,
  backgroundRepeat: 'no-repeat',
  backgroundSize: size,
  backgroundPosition: position,
})

/** The well of a piece's slot: its own picture, or its cut of the kit's. `role` is null out of the kit. */
export function pieceWell(
  role: PieceRole | null,
  own: Picture | null,
  kitPicture: Picture | null,
): Well {
  if (own) return well(own.thumb, KIT_CUT.weapon)
  if (kitPicture && role) return well(kitPicture.full, KIT_CUT[role])
  return {}
}
