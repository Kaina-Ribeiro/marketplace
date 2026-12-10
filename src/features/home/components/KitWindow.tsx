// The kit window (#cats): the leather frame with the kit's piece-by-piece animation, its prices,
// and the parchment of categories that filters the showcase (Main.dc.html; the phone version
// scales the same scene, home.css). Positions and timings of the scene are the approved ones.
//
// The scene comes as a prop (features/catalog/components/KitScene, composed in app/page.tsx): a
// feature may not import another feature's components.
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { HomeCategory, HomeKit } from '@/features/catalog/server/home'
import { formatBRL } from '@/lib/money'
import { KitStage } from '@/lib/ui/KitStage'
import { LeatherFrame } from '@/lib/ui/LeatherFrame'
import { Price } from '@/lib/ui/Price'
import { CategoryButtons } from './CategoryButtons'
import { Savings } from './KitMotion'

/** The kit window with the categories; nothing when there is neither a kit nor a category. */
export function KitWindow({
  kit,
  scene,
  categories,
}: {
  kit: HomeKit | null
  /** The kit's scene, or null without a kit. */
  scene: ReactNode
  categories: HomeCategory[]
}) {
  if (!kit && categories.length === 0) return null
  return (
    <section id="cats" className="hm-cats-sec">
      <div className="kwin">
        {kit ? (
          <KitStage className="kitb kit1 kwood hm-kitb">
            <div className="k-grid" aria-hidden="true" />
            <div className="k-light" aria-hidden="true" />
            {scene}
            <div className="rs-kt hm-ktext">
              <span className="hm-kchip">Kit com {kit.pieces.length} peças, um pedido só</span>
              <h3>{kit.name}</h3>
              <div className="hm-kprices">
                <span className="hm-ksep">
                  <span>Separado</span>
                  <span>{formatBRL(kit.separatePriceCents)}</span>
                </span>
                <span className="hm-kin">
                  <span>No kit</span>
                  <Price cents={kit.priceCents} className="hm-pr-kit" />
                </span>
                {kit.separatePriceCents > kit.priceCents ? (
                  <span className="hm-ksave">
                    <Savings cents={kit.separatePriceCents - kit.priceCents} />
                  </span>
                ) : null}
              </div>
              <Link href={`/kit/${kit.slug}`} className="btn btn-cta hm-kgo">
                Ver o kit
              </Link>
            </div>
          </KitStage>
        ) : null}
        {categories.length > 0 ? (
          <CategoryButtons categories={categories} withKit={kit !== null} />
        ) : null}
        <LeatherFrame />
      </div>
    </section>
  )
}
