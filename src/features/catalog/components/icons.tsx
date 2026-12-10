// The icons of the item and kit pages, from Item.dc.html and Kit.dc.html.
import type { LineIconName } from '@/lib/ui/LineIcon'
import type { Attribute } from '../domain/card'

/** The type's own icon, for the types the artboards draw; the others use the category tag. */
const TYPE_ICON: Record<string, LineIconName> = {
  Pérola: 'pearl',
  Roupa: 'outfit',
  Chapéu: 'hat',
  Arma: 'sword',
}

const LABEL_ICON: Record<string, LineIconName> = {
  Qualidade: 'gem',
  Nível: 'bars',
  Dano: 'bars',
  HP: 'bars',
  Ataque: 'bars',
  Defesa: 'bars',
  Agilidade: 'bars',
  Sorte: 'bars',
  Efeito: 'sword',
  Uso: 'sword',
  Para: 'person',
  Personagem: 'person',
  Duração: 'clock',
}

/** The icon of an attribute line; the list icon for a label the artboards never drew. */
export function attributeIcon({ label, value }: Attribute): LineIconName {
  if (label === 'Tipo') return TYPE_ICON[value] ?? 'tag'
  return LABEL_ICON[label] ?? 'list'
}
