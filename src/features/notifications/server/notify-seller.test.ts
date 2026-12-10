// The notice of a paid order against a local server in Discord's place. The real Discord is never called.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/lib/env'
import { notifyNickFixed, notifySeller } from './notify-seller'

const order = { number: 1187, itemName: 'Espada', quantity: 1, nick: 'Rafa_OB', itemImageKey: null }
const secret = 'a-secret-token'

let server: Server
let received: { method?: string; type?: string; body: string }[]
/** How the fake Discord answers: a status, or null for no answer at all. */
let status: number | null
let logged: string

beforeEach(async () => {
  received = []
  status = 204
  logged = ''
  for (const level of ['error', 'warn', 'log'] as const) {
    vi.spyOn(console, level).mockImplementation((...all) => void (logged += all.map(String).join()))
  }
  server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    received.push({ method: request.method, type: request.headers['content-type'], body })
    if (status !== null) response.writeHead(status, { location: '/elsewhere' }).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  env.orderWebhookUrl = `http://127.0.0.1:${port}/api/webhooks/1/${secret}`
})

afterEach(() => {
  env.orderWebhookUrl = null
  vi.restoreAllMocks()
  server.closeAllConnections()
  server.close()
})

describe('notifySeller', () => {
  it('posts one message', async () => {
    await notifySeller(order)
    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({ method: 'POST', type: 'application/json' })
    const message = JSON.parse(received[0]!.body)
    expect(message.content).toContain('Pedido 1187: 1 × Espada')
    expect(message.embeds[0].description).toContain(`${env.siteUrl}/painel/pedido/1187`)
    expect(message.allowed_mentions).toEqual({ parse: [] })
    expect(logged).toBe('')
  })

  it('sends nothing without the secret, and says nothing', async () => {
    env.orderWebhookUrl = null
    await notifySeller(order)
    expect([received, logged]).toEqual([[], ''])
  })

  it.each([400, 404, 429, 500, 302])('a %s only leaves a line in the log', async (answer) => {
    status = answer
    await notifySeller(order)
    expect(received).toHaveLength(1)
    expect(logged).toContain('order 1187')
    expect(logged).toContain(answer === 302 ? 'TypeError' : String(answer))
    expect(logged).not.toContain(secret)
  })

  it('gives up on a Discord that never answers', async () => {
    status = null
    const start = Date.now()
    await notifySeller(order, 100)
    expect(Date.now() - start).toBeLessThan(2_000)
    expect(logged).toContain('TimeoutError')
    expect(logged).not.toContain(secret)
  })

  it('does not throw when Discord is down', async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    await notifySeller(order)
    expect(logged).toContain('order 1187')
    expect(logged).not.toContain(secret)
  })
})

describe('notifyNickFixed', () => {
  const fixed = { number: 1187, oldNick: 'Rafa', nick: 'Rafa2' }

  it('posts one message', async () => {
    await notifyNickFixed(fixed)
    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({ method: 'POST', type: 'application/json' })
    const message = JSON.parse(received[0]!.body)
    expect(message.content).toContain('pedido 1187: agora é Rafa2')
    expect(message.embeds[0].description).toContain(`${env.siteUrl}/painel/pedido/1187`)
    expect(logged).toBe('')
  })

  it('a failure only leaves a line in the log, without the address', async () => {
    status = 404
    await notifyNickFixed(fixed)
    expect(logged).toContain('order 1187')
    expect(logged).not.toContain(secret)
  })
})
