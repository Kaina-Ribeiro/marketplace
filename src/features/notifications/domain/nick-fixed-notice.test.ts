// Unit tests of the Discord message of a corrected nick: its words, its link, and that a nick never becomes
// a mention, a link or formatting in the seller's channel.
import { expect, it } from 'vitest'
import { nickFixedNotice } from './nick-fixed-notice'
import { plainText } from './paid-notice'

it('says the new nick, the one of the notice before, and where the order is', () => {
  const order = { number: 1187, oldNick: 'Rafa', nick: 'Rafa2' }
  expect(nickFixedNotice(order, 'https://loja.example')).toEqual({
    content: '✏️ Nick corrigido no pedido 1187: agora é Rafa2',
    embeds: [
      {
        description:
          'Envie para o nick **Rafa2**. O aviso anterior dizia Rafa.\n\n' +
          '[Abrir o pedido 1187](https://loja.example/painel/pedido/1187)',
      },
    ],
    allowed_mentions: { parse: [] },
  })
})

it('shows both nicks as they were typed', () => {
  const oldNick = '<@123> Rafa_OB'
  const nick = '**@everyone** [x](https://evil.example)'
  const notice = nickFixedNotice({ number: 1187, oldNick, nick }, 'https://loja.example')
  expect(notice.content).toBe(`✏️ Nick corrigido no pedido 1187: agora é ${plainText(nick)}`)
  expect(notice.embeds[0]!.description).toContain(
    `o nick **${plainText(nick)}**. O aviso anterior dizia ${plainText(oldNick)}.`,
  )
  expect(notice.allowed_mentions).toEqual({ parse: [] })
})
