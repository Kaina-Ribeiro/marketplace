// The menu of the panel (pure): a section is here only when its screen exists, so there is never a dead link.
import { rolesThat } from '@/features/auth/domain/access'
import type { Role } from '@/features/auth/domain/account'
import type { PanelIconName } from '@/lib/ui/panel/PanelIcon'

type Section = { label: string; icon: PanelIconName; roles: readonly Role[] }

/** Each section by its address, in the menu's order. Everything under an address belongs to it. */
const sections = {
  '/painel': { label: 'Pedidos', icon: 'mail', roles: rolesThat.usePanel },
  '/painel/itens': { label: 'Itens', icon: 'bag', roles: rolesThat.usePanel },
  '/painel/loja': { label: 'Loja', icon: 'store', roles: rolesThat.manageStore },
} as const satisfies Record<string, Section>

/** The address of a section. */
export type PanelPath = keyof typeof sections

/** A section as the menu draws it. */
export type MenuSection = { href: PanelPath; label: string; icon: PanelIconName }

/** The pages of "Loja", in the order of its own menu. */
export const storePages = [
  { href: '/painel/loja', label: 'Dados da loja' },
  { href: '/painel/loja/textos', label: 'Textos' },
  { href: '/painel/loja/mais-vendidos', label: 'Mais vendidos' },
  { href: '/painel/loja/pessoas', label: 'Pessoas' },
] as const

/** The sections this role opens. */
export function sectionsOf(role: Role): MenuSection[] {
  return (Object.keys(sections) as PanelPath[])
    .filter((href) => (sections[href].roles as readonly Role[]).includes(role))
    .map((href) => ({ href, label: sections[href].label, icon: sections[href].icon }))
}

/** The section a page belongs to: the one with the longest address that the page's starts with. */
export function currentSection<Path extends string>(
  path: string,
  addresses: readonly Path[],
): Path | null {
  const around = addresses.filter((address) => path === address || path.startsWith(`${address}/`))
  return around.sort((a, b) => b.length - a.length)[0] ?? null
}
