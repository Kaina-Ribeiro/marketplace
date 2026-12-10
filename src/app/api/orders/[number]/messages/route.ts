// GET and POST /api/orders/<number>/messages: the chat of an order, for its buyer, its seller and the
// owner. The answers are in features/orders/server/chat.ts.
import { readChat, writeChat } from '@/features/orders/server/chat'

type Context = RouteContext<'/api/orders/[number]/messages'>

/** The messages after `?after=<id>`. */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  return readChat(request, (await params).number)
}

/** Writes `{ text }`. */
export async function POST(request: Request, { params }: Context): Promise<Response> {
  return writeChat(request, (await params).number)
}
