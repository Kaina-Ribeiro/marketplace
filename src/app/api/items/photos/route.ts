// POST /api/items/photos: the photo of an item or kit, sent from the panel before its form. The answer is in
// features/catalog/server/item-photo.ts.
import { receiveItemPhoto } from '@/features/catalog/server/item-photo'

export function POST(request: Request): Promise<Response> {
  return receiveItemPhoto(request)
}
