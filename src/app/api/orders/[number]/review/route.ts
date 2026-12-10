// POST and PUT /api/orders/<number>/review: the buyer writes or changes the review of a delivered order. The
// answers are in features/reviews/server/answers.ts.
import { postReview, putReview } from '@/features/reviews/server/answers'

type Context = RouteContext<'/api/orders/[number]/review'>

/** Writes the order's one review. */
export async function POST(request: Request, { params }: Context): Promise<Response> {
  return postReview(request, (await params).number)
}

/** Changes it. */
export async function PUT(request: Request, { params }: Context): Promise<Response> {
  return putReview(request, (await params).number)
}
