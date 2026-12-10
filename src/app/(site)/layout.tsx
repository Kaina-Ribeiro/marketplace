// The store: every page but the panel's, inside the site's header and footer.
import type { ReactNode } from 'react'
import { SiteFrame } from '@/features/shell/components/SiteFrame'

/** Wraps every page of the store. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>
}
