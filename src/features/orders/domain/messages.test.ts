import { describe, expect, it } from 'vitest'
import {
  authorOf,
  autoDeliveredText,
  cleanCaption,
  cleanMessage,
  isGoodStep,
  lastId,
  MAX_MESSAGE_LENGTH,
  mergeMessages,
  nickFixedText,
  refundedText,
  type ChatMessage,
} from './messages'

describe('cleanMessage', () => {
  it('keeps what was typed, without the spaces at the ends', () => {
    expect(cleanMessage('  Oi, chegou?\nObrigado! \n')).toBe('Oi, chegou?\nObrigado!')
  })

  it('never changes HTML: it is text', () => {
    expect(cleanMessage('<b>oi</b> & tchau')).toBe('<b>oi</b> & tchau')
  })

  it('accepts from 1 to 1,000 characters', () => {
    expect(MAX_MESSAGE_LENGTH).toBe(1000)
    expect(cleanMessage('a')).toBe('a')
    expect(cleanMessage('a'.repeat(1000))).toHaveLength(1000)
    expect(cleanMessage(` ${'a'.repeat(1000)} `)).toHaveLength(1000)
    expect(cleanMessage('a'.repeat(1001))).toBeNull()
  })

  it.each([
    ['nothing', ''],
    ['only spaces', ' \n\t '],
    ['only invisible characters', '​⁠­'],
    ['a character Postgres cannot store', 'oi\u0000'],
    ['something that is not text', 12],
    ['a missing text', undefined],
  ])('refuses %s', (_name, value) => {
    expect(cleanMessage(value)).toBeNull()
  })
})

describe('cleanCaption', () => {
  it('is a text like any other, or nothing', () => {
    expect(cleanCaption(' Não chegou ')).toBe('Não chegou')
    expect(cleanCaption(' \n ')).toBe('')
    expect(cleanCaption('')).toBe('')
    expect(cleanCaption('a'.repeat(1001))).toBeNull()
    expect(cleanCaption(undefined)).toBeNull()
  })
})

describe('authorOf', () => {
  const order = { buyerId: 'rafa', sellerUserId: 'lumi' }

  it.each([
    ['the buyer', 'rafa', 'buyer', 'buyer'],
    ["the order's seller", 'lumi', 'seller', 'seller'],
    ['the owner, as the store', 'bel', 'owner', 'owner'],
    ['an owner who bought it, as the buyer', 'rafa', 'owner', 'buyer'],
    ['an owner who sells it, as the seller', 'lumi', 'owner', 'seller'],
  ] as const)('%s', (_name, id, role, author) => {
    expect(authorOf({ id, role }, order)).toBe(author)
  })
})

describe('mergeMessages and lastId', () => {
  const message = (id: number): ChatMessage => ({
    id,
    author: 'buyer',
    mine: true,
    text: `${id}`,
    photo: null,
    requestKey: null,
    createdAt: '2026-12-03T17:02:00Z',
  })
  const ids = (list: ChatMessage[]) => list.map(({ id }) => id)

  it('puts what came from the page, the polls and the own sending in order, each once', () => {
    const page = [message(1), message(2)]
    const polled = [message(2), message(5), message(7)]
    const sent = [message(7), message(6)]
    expect(ids(mergeMessages(page, polled, sent))).toEqual([1, 2, 5, 6, 7])
  })

  it('asks for what comes after the last one read, or for everything', () => {
    expect(lastId([message(1)], [message(4), message(9)])).toBe(9)
    expect(lastId([message(3)], [])).toBe(3)
    expect(lastId([], [])).toBe(0)
  })
})

describe('the lines of the steps', () => {
  it('say when the order was delivered by itself', () => {
    expect(autoDeliveredText(3)).toBe('Entregue automaticamente, 3 dias depois do envio')
    expect(autoDeliveredText(1)).toBe('Entregue automaticamente, 1 dia depois do envio')
  })

  it('have the green tick, except the ones that are no progress', () => {
    const good = ['Pix aprovado', 'Enviado no correio do jogo', 'Entregue', autoDeliveredText(3)]
    expect(good.every(isGoodStep)).toBe(true)
    expect(isGoodStep(refundedText) && isGoodStep(nickFixedText('A', 'B'))).toBe(true)
    const bad = ['Pedido cancelado', 'O prazo para pagar acabou']
    expect(bad.some(isGoodStep)).toBe(false)
  })
})
