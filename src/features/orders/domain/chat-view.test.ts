import { describe, expect, it } from 'vitest'
import { chatDays, photoRoom, type Outgoing } from './chat-view'
import type { ChatMessage } from './messages'

const now = '2026-12-03T17:30:00.000Z' // 14:30 in São Paulo
let nextId = 0
const message = (
  text: string,
  createdAt: string,
  change: Partial<ChatMessage> = {},
): ChatMessage => ({
  id: (nextId += 1),
  author: 'seller',
  mine: false,
  text,
  photo: null,
  requestKey: null,
  createdAt,
  ...change,
})
const outgoing = (text: string, change: Partial<Outgoing> = {}): Outgoing => ({
  text,
  photo: null,
  requestKey: `key of ${text}`,
  problem: null,
  sent: null,
  ...change,
})
/** The chat as lists of texts: one per day, with one per group inside. */
const shape = (messages: ChatMessage[], outbox: Outgoing[] = []) =>
  chatDays(messages, outbox, 'buyer', now).map((day) => [
    day.label,
    ...day.groups.map((group) => group.messages.map((shown) => shown.text)),
  ])

describe('days', () => {
  it('"Hoje", "Ontem" and the date, by the day of São Paulo', () => {
    expect(
      shape([
        message('a', '2026-12-01T15:00:00Z'),
        message('b', '2026-12-02T15:00:00Z'),
        // 23:59 of the 2nd and 00:00 of the 3rd in São Paulo, both the 3rd in UTC.
        message('c', '2026-12-03T02:59:00Z'),
        message('d', '2026-12-03T03:00:00Z'),
      ]),
    ).toEqual([
      ['01/12/2026', ['a']],
      ['Ontem', ['b'], ['c']],
      ['Hoje', ['d']],
    ])
  })
})

describe('groups', () => {
  it('joins messages in a row of the same person, until 5 minutes go by', () => {
    expect(
      shape([
        message('a', '2026-12-03T17:00:00Z'),
        message('b', '2026-12-03T17:04:59Z'),
        message('c', '2026-12-03T17:09:59Z'),
        message('d', '2026-12-03T17:10:00Z', { author: 'buyer', mine: true }),
        message('e', '2026-12-03T17:10:10Z'),
      ]),
    ).toEqual([['Hoje', ['a', 'b'], ['c'], ['d'], ['e']]])
  })

  it('a step of the order stands alone and ends the group', () => {
    const at = '2026-12-03T17:00:00Z'
    expect(
      shape([
        message('a', at),
        message('Enviado', at, { author: 'system' }),
        message('Entregue', at, { author: 'system' }),
        message('b', at),
      ]),
    ).toEqual([['Hoje', ['a'], ['Enviado'], ['Entregue'], ['b']]])
  })
})

describe('what this page sent', () => {
  it('shows at once, after everything else and as a message of who is reading', () => {
    const [day] = chatDays([message('a', now)], [outgoing('oi')], 'buyer', now)
    expect(day!.groups[1]).toMatchObject({ author: 'buyer', mine: true })
    expect(day!.groups[1]!.messages).toEqual([
      {
        key: 'key of oi',
        text: 'oi',
        photo: null,
        createdAt: now,
        state: 'sending',
        problem: null,
      },
    ])
  })

  it('is the same one line when the server has it, by the answer or by a poll', () => {
    const own = { author: 'buyer' as const, mine: true, requestKey: 'key of oi' }
    const saved = message('oi', '2026-12-03T17:29:00Z', own)
    const line = {
      key: 'key of oi',
      text: 'oi',
      photo: null,
      createdAt: saved.createdAt,
      state: 'sent',
    }
    for (const [messages, outbox] of [
      [[saved], [outgoing('oi')]],
      [[], [outgoing('oi', { sent: saved })]],
      [[saved], [outgoing('oi', { sent: saved })]],
      // The answer was lost, but the message had arrived.
      [[saved], [outgoing('oi', { problem: 'Não deu' })]],
    ] as const) {
      const days = chatDays([...messages], [...outbox], 'buyer', now)
      expect(days.flatMap((day) => day.groups.flatMap((group) => group.messages))).toEqual([
        { ...line, problem: null },
      ])
    }
  })

  it('a message that did not go ends its group: its buttons are under it', () => {
    const outbox = [outgoing('a'), outgoing('b', { problem: 'Não deu' }), outgoing('c')]
    expect(shape([], outbox)).toEqual([['Hoje', ['a', 'b'], ['c']]])
    const states = chatDays([], outbox, 'buyer', now)[0]!.groups.flatMap((group) =>
      group.messages.map((shown) => [shown.state, shown.problem]),
    )
    expect(states).toEqual([
      ['sending', null],
      ['failed', 'Não deu'],
      ['sending', null],
    ])
  })
})

describe('photos', () => {
  const size = { width: 1200, height: 800 }
  const onServer = { thumb: '/t', full: '/f', ...size }
  const here = { url: 'blob:here', ...size }
  const photos = (messages: ChatMessage[], outbox: Outgoing[] = []) =>
    chatDays(messages, outbox, 'buyer', now).flatMap((day) =>
      day.groups.flatMap((group) => group.messages.map(({ photo }) => photo)),
    )

  it('of the server by its addresses, of this page by the file it has', () => {
    expect(photos([message('', now, { photo: onServer })])).toEqual([onServer])
    expect(photos([], [outgoing('', { photo: here })])).toEqual([
      { thumb: 'blob:here', full: 'blob:here', ...size },
    ])
  })

  it('the one this page sent stays the same when the server has it', () => {
    const arrived = message('', now, { photo: onServer, requestKey: 'k' })
    const sent = outgoing('', { photo: here, requestKey: 'k' })
    const same = [{ thumb: 'blob:here', full: 'blob:here', ...size }]
    expect(photos([arrived], [sent])).toEqual(same)
    expect(photos([], [{ ...sent, sent: arrived }])).toEqual(same)
    // After a reload the file may be gone.
    const lost = { ...sent, photo: { ...here, url: null } }
    expect(photos([arrived], [lost])).toEqual([onServer])
    expect(photos([], [lost])).toEqual([{ thumb: null, full: null, ...size }])
  })

  it.each([
    ['a screen', 1920, 1080, { width: 260, height: 146 }],
    ['a phone', 1080, 2400, { width: 180, height: 300 }],
    ['a square', 500, 500, { width: 260, height: 260 }],
    ['a banner', 3000, 300, { width: 260, height: 100 }],
  ])('%s has a fixed room in the conversation', (_name, width, height, room) => {
    expect(photoRoom({ width, height })).toEqual(room)
  })
})
