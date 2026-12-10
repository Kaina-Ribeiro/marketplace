// Integration test of the storage client's limits (audit 2026-12-09, O02): a storage that accepts the
// connection and never answers fails the call after two tries instead of holding it forever.
import { createServer, type Socket } from 'node:net'
import { HeadBucketCommand } from '@aws-sdk/client-s3'
import { afterEach, describe, expect, it } from 'vitest'
import { STORAGE_LIMITS, newStorageClient } from './storage'

const sockets: Socket[] = []
const silent = createServer((socket) => sockets.push(socket))

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy()
  await new Promise((resolve) => silent.close(resolve))
})

describe('the storage client', () => {
  it('gives up on a silent storage after its time limit, trying twice', async () => {
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve))
    const address = silent.address()
    if (!address || typeof address === 'string') throw new Error('no port')
    // The real limits, shortened so the test does not wait 20 s.
    const client = newStorageClient(`http://127.0.0.1:${address.port}`, {
      ...STORAGE_LIMITS,
      requestTimeout: 300,
    })
    const started = Date.now()
    await expect(client.send(new HeadBucketCommand({ Bucket: 'any' }))).rejects.toThrow()
    expect(Date.now() - started).toBeLessThan(3_000)
    expect(sockets.length).toBe(STORAGE_LIMITS.maxAttempts)
    client.destroy()
  })

  it('waits at most 10 s for an answer and 3 s to connect, trying twice', () => {
    expect(STORAGE_LIMITS).toEqual({
      connectionTimeout: 3_000,
      requestTimeout: 10_000,
      maxAttempts: 2,
    })
  })
})
