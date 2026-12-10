import 'server-only'

// The answer of POST /api/items/photos. The photo of an item goes apart from its form, as soon as it is
// chosen: the form then carries only its key (a server action takes 1 MB at most), and the person knows at
// once when the file is no good.
import { rolesThat } from '@/features/auth/domain/access'
import { getCurrentUser } from '@/features/auth/server/session'
import { IMAGE_MAX_BYTES, ImageError } from '@/features/media/domain/images'
import { imageUrl, saveImage } from '@/features/media/server/images'
import { hit } from '@/lib/rate-limit'
import { readBody } from '@/lib/read-body'
import { isSameOrigin } from '@/lib/same-origin'
import { itemPhotoLimit } from './limits'

/** The status of each reason a photo is refused for. */
const refusedPhoto = { too_large: 413, unsupported_type: 415, invalid_image: 422 } as const

const refuse = (status: number) => new Response(null, { status })

/**
 * The body is the file itself: 201 `{ key, thumb, full }`; 401 and 403 for who may not, 413 above 12 MB, 415
 * for what is not a JPEG, PNG or WebP, 422 for one that does not open, 429 for too many.
 */
export async function receiveItemPhoto(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403)
  const user = await getCurrentUser()
  // Before the body is read: who may not send a photo does not make the server receive one.
  if (!user) return refuse(401)
  if (!rolesThat.usePanel.some((role) => role === user.role)) return refuse(403)
  if (!(await hit(itemPhotoLimit, user.id))) return refuse(429)
  const file = await readBody(request, IMAGE_MAX_BYTES)
  if (!file) return refuse(413)
  try {
    const { key } = await saveImage(file)
    const image = { key, thumb: imageUrl(key, 'thumb'), full: imageUrl(key, 'full') }
    return Response.json(image, { status: 201 })
  } catch (error) {
    if (error instanceof ImageError) return refuse(refusedPhoto[error.reason])
    throw error
  }
}
