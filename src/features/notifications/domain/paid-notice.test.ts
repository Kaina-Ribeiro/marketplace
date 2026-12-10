// Unit tests of the Discord message of a paid order: its words, its link and picture, and that nothing a
// buyer types becomes a mention, a link or formatting in the seller's channel.
import { describe, expect, it } from 'vitest'
import { paidNotice, plainText } from './paid-notice'

const order = {
  number: 1187,
  itemName: 'Espada do Trovão',
  quantity: 2,
  nick: 'Rafa',
  picture: '/imagens/3f8a/thumb.webp',
}

describe('paidNotice', () => {
  it('says what was sold, to which nick, and where the order is', () => {
    expect(paidNotice(order, 'https://loja.example')).toEqual({
      content: '🛍️ Oba, venda nova! Pedido 1187: 2 × Espada do Trovão',
      embeds: [
        {
          description:
            'O Pix foi aprovado. Envie no correio do jogo para o nick **Rafa**.\n\n' +
            '[Abrir o pedido 1187](https://loja.example/painel/pedido/1187)',
          thumbnail: { url: 'https://loja.example/imagens/3f8a/thumb.webp' },
        },
      ],
      allowed_mentions: { parse: [] },
    })
  })

  it('has no picture when the item has none, or when Discord cannot reach the site', () => {
    const [bare] = paidNotice({ ...order, picture: null }, 'https://loja.example').embeds
    expect(bare).not.toHaveProperty('thumbnail')
    const [local] = paidNotice(order, 'http://localhost:3000').embeds
    expect(local).not.toHaveProperty('thumbnail')
  })

  it('shows a nick full of tricks as it was typed', () => {
    const nick = '**@everyone** [x](https://evil.example)'
    const { embeds, allowed_mentions } = paidNotice({ ...order, nick }, 'https://loja.example')
    expect(embeds[0]!.description).toContain(`o nick **${plainText(nick)}**.`)
    expect(allowed_mentions).toEqual({ parse: [] })
  })
})

describe('plainText', () => {
  it.each([
    ['Rafa_OB', 'Rafa\\_OB'],
    ['@everyone', '\\@everyone'],
    ['<@123> <#4>', '\\<\\@123\\> \\<\\#4\\>'],
    ['**a** ~~b~~ ||c|| `d`', '\\*\\*a\\*\\* \\~\\~b\\~\\~ \\|\\|c\\|\\| \\`d\\`'],
    ['https://evil.example', 'https\\:\\/\\/evil.example'],
    ['\\*', '\\\\\\*'],
    ['Zé Ação 龍 ♥', 'Zé Ação 龍 ♥'],
    ['a\n# b\r\n> c', 'a \\# b \\> c'],
  ])('%j', (typed, text) => {
    expect(plainText(typed)).toBe(text)
  })
})
