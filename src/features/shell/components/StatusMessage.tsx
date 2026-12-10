// The body of the not-found and error pages (texts approved by the owner on 2026-12-02): a title,
// one line of text and one button. There is no artboard for it, so it is the card of the purchase pages
// under the sky of the home, where the shot missed (SkyShot.tsx, materials.css) [proposal].
import type { ReactNode } from 'react'
import { SkyMiss } from '@/lib/ui/SkyShot'

/** A title, text and action; `action` is the page's one button. */
export function StatusMessage({
  title,
  text,
  action,
}: {
  title: string
  text: string
  action: ReactNode
}) {
  return (
    <div className="fl-main">
      <div className="fl-band" aria-hidden="true" />
      <div className="it-wrap st-wrap">
        <section className="fl-card st-card">
          <SkyMiss />
          <div className="st-msg">
            <h1 className="fl-h1">{title}</h1>
            <p className="fl-lead">{text}</p>
            <div className="st-act">{action}</div>
          </div>
        </section>
      </div>
    </div>
  )
}
