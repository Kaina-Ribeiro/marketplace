// The Discord message that tells the seller the nick of a paid order was corrected (pure). Its
// words are a [proposal]: no artboard draws it.
import { orderLink, plainText } from './paid-notice'

/** `oldNick` is the one of the notice before this one. */
export type NickFixed = { number: number; oldNick: string; nick: string }

/** The body of the request to the webhook. `content` is what the phone shows in its notification. */
export function nickFixedNotice({ number, oldNick, nick }: NickFixed, siteUrl: string) {
  return {
    content: `✏️ Nick corrigido no pedido ${number}: agora é ${plainText(nick)}`,
    embeds: [
      {
        description:
          `Envie para o nick **${plainText(nick)}**. O aviso anterior dizia ${plainText(oldNick)}.\n\n` +
          orderLink(number, siteUrl),
      },
    ],
    // Nobody is ever pinged, whatever the texts say.
    allowed_mentions: { parse: [] },
  }
}
