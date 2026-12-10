// POST /api/orders/<number>/photos: a message with a photo in the chat of an order. The answer is in
// features/orders/server/chat.ts.
import { writePhoto } from '@/features/orders/server/chat'

export async function POST(
  request: Request,
  { params }: RouteContext<'/api/orders/[number]/photos'>,
): Promise<Response> {
  return writePhoto(request, (await params).number)
}
