// Reads the body of a request up to a limit, for the route handlers that receive one.

/**
 * The whole body, or null when it has more than `maxBytes` or its sending was interrupted. What the
 * browser says in `content-length` can only refuse it earlier: the bytes are counted as they arrive, and
 * the rest is not read.
 */
export async function readBody(request: Request, maxBytes: number): Promise<Buffer | null> {
  if (Number(request.headers.get('content-length')) > maxBytes) return null
  const reader = request.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(chunks)
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } catch {
    return null
  }
}
