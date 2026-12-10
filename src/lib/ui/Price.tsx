// The big price, as the artboards draw it on every page ("R$" and the cents smaller, class `pr`).
import { brlParts } from '@/lib/money'

/** `<span class="pr">` with "R$", the reais and ",00"; the size comes from `className`'s CSS. */
export function Price({ cents, className = '' }: { cents: number; className?: string }) {
  const { currency, whole, cents: rest } = brlParts(cents)
  return (
    <span className={`pr ${className}`.trim()}>
      <span className="cur">{currency}</span>
      {whole}
      <span className="ct">{rest}</span>
    </span>
  )
}
