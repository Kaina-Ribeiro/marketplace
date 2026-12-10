import { describe, expect, it } from 'vitest'
import { readBody } from './read-body'

/** A request whose body arrives in these pieces, without a `content-length`, and how many were taken. */
function streamed(pieces: string[], { breaks = false } = {}) {
  const taken = { count: 0, cancelled: false }
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const piece = pieces[taken.count]
        if (piece === undefined) {
          if (breaks) controller.error(new Error('The connection fell.'))
          else controller.close()
          return
        }
        taken.count += 1
        controller.enqueue(new TextEncoder().encode(piece))
      },
      cancel() {
        taken.cancelled = true
      },
    },
    { highWaterMark: 0 },
  )
  const init = { method: 'POST', body, duplex: 'half' } as RequestInit
  return { request: new Request('http://localhost:3000', init), taken }
}

describe('readBody', () => {
  it('reads a body up to the limit, in as many pieces as it comes', async () => {
    expect((await readBody(streamed(['abc', 'de']).request, 5))?.toString()).toBe('abcde')
    expect((await readBody(new Request('http://localhost:3000'), 5))?.toString()).toBe('')
  })

  it('stops reading at the limit, even when nobody said how big the body is', async () => {
    const { request, taken } = streamed(Array.from({ length: 1000 }, () => 'abc'))
    expect(await readBody(request, 5)).toBeNull()
    expect(taken).toEqual({ count: 2, cancelled: true })
  })

  it('does not read a body that says it is too big', async () => {
    const { request, taken } = streamed(['abc'])
    request.headers.set('content-length', '6')
    expect(await readBody(request, 5)).toBeNull()
    expect(taken.count).toBe(0)
  })

  it('is null when the sending is interrupted', async () => {
    expect(await readBody(streamed(['abc'], { breaks: true }).request, 5)).toBeNull()
  })
})
