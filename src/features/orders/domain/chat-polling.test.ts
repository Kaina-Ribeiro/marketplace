import { expect, it } from 'vitest'
import { CHAT_POLL_MS, chatPollDelay } from './chat-polling'

it('asks every 4 s while the server answers', () => {
  expect(CHAT_POLL_MS).toBe(4_000)
  expect(chatPollDelay(0)).toBe(4_000)
})

it('doubles the wait after each failure in a row, up to 60 s (audit 2026-12-09, C03)', () => {
  expect([1, 2, 3, 4, 5, 6, 40].map(chatPollDelay)).toEqual([
    8_000, 16_000, 32_000, 60_000, 60_000, 60_000, 60_000,
  ])
})
