// GET /imagens/<id>/<size>.webp: item images, streamed from the storage on this site's own origin
// so the Content Security Policy keeps `img-src 'self'` (task 1.5). Public on purpose (images are
// public); only the exact shape imageUrl() makes is accepted, everything else is a 404.
import { imagePath, readImage } from '@/features/media/server/images'

/** The image, with a one-year immutable cache (keys never change content), or 404. */
export async function GET(_request: Request, ctx: RouteContext<'/imagens/[id]/[file]'>) {
  const { id, file } = await ctx.params
  const path = imagePath(id, file)
  const image = path ? await readImage(path.key, path.size) : null
  if (!image) return new Response('Not found', { status: 404 })
  return new Response(image.body, {
    headers: { 'Content-Type': image.contentType, 'Cache-Control': image.cacheControl },
  })
}
