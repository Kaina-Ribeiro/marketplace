// "Loja" of the panel, for the owner only: its menu around the four pages. It guards nothing: each page checks
// who is asking before it reads, like the rest of the panel.
import type { ReactNode } from 'react'
import { StoreNav } from '@/features/shell/components/StoreNav'

export default function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pn-store">
      <StoreNav />
      <div>{children}</div>
    </div>
  )
}
