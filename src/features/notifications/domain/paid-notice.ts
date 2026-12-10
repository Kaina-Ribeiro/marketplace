// The Discord message that tells the seller an order was paid (pure). Its words are a [proposal]: no
// artboard draws it.
import { panelOrderHref } from '@/features/orders/domain/panel'

/** What the message says about an order. Nothing about the buyer but the nick. */
export type PaidOrder = {
  number: number
  itemName: string
  quantity: number
  nick: string
  /** The item's picture on this site (`/imagens/…`), or null when it has none. */
  picture: string | null
}

/**
 * A text that Discord shows exactly as it was typed, on one line: no bold, link, mention or title comes
 * out of it. A backslash before a symbol makes Discord show the symbol.
 */
export const plainText = (typed: string): string =>
  typed.replace(/\s+/g, ' ').replace(/[\\*_~|`<>[\]#@:/]/g, '\\$&')

/** The link that ends every message: the order in the panel, where the seller copies the nick. */
export const orderLink = (number: number, siteUrl: string): string =>
  `[Abrir o pedido ${number}](${siteUrl}${panelOrderHref(number)})`

/** The body of the request to the webhook. `content` is what the phone shows in its notification. */
export function paidNotice(order: PaidOrder, siteUrl: string) {
  const { number, quantity, picture } = order
  const item = plainText(order.itemName)
  const nick = plainText(order.nick)
  // Discord fetches the picture itself, so it needs the site on the internet (https outside local).
  const thumbnail = picture && siteUrl.startsWith('https://') ? { url: siteUrl + picture } : null
  return {
    content: `🛍️ Oba, venda nova! Pedido ${number}: ${quantity} × ${item}`,
    embeds: [
      {
        description:
          `O Pix foi aprovado. Envie no correio do jogo para o nick **${nick}**.\n\n` +
          orderLink(number, siteUrl),
        ...(thumbnail && { thumbnail }),
      },
    ],
    // Nobody is ever pinged, whatever the texts say.
    allowed_mentions: { parse: [] },
  }
}
