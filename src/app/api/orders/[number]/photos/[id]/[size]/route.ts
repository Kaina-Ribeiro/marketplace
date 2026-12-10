// GET /api/orders/<number>/photos/<message id>/<full or thumb>: the photo of a message, only for who may
// read the chat. The answer is in features/orders/server/chat.ts.
import { readPhoto } from '@/features/orders/server/chat'

export async function GET(
  request: Request,
  { params }: RouteContext<'/api/orders/[number]/photos/[id]/[size]'>,
): Promise<Response> {
  return readPhoto(request, await params)
}
