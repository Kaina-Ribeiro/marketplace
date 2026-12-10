// The 404 of any unknown address, and of the panel for who may not open it: the same page as in the store,
// which tells nothing about what is there. Next.js puts this page in the tree of every route, kept ones too, so
// it reads nothing of the visit (StoreFrame, src/lib/store-cache.ts).
import { StoreFrame } from '@/features/shell/components/StoreFrame'
import NotFound from './(site)/not-found'

/** The 404 page with the site's header and footer. */
export default function UnknownAddress() {
  return (
    <StoreFrame>
      <NotFound />
    </StoreFrame>
  )
}
