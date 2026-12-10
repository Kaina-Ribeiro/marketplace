// The home (task 1.5): Main.dc.html from 431 px, HomeCelular.dc.html up to 430 px, both themes.
// Every item, price and stock number comes from the database for the current game server. Kept between
// visits (src/lib/store-cache.ts): a changed price shows on the next visit after the change.
import type { Metadata } from 'next'
import { ItemCard } from '@/features/catalog/components/ItemCard'
import { KitScene } from '@/features/catalog/components/KitScene'
import {
  getHomeCategories,
  getHomeKit,
  getHomeRanking,
  getHomeShowcase,
} from '@/features/catalog/server/home'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { FaqSection } from '@/features/home/components/FaqSection'
import { HomeHero, TrustStrip } from '@/features/home/components/HomeHero'
import { KitWindow } from '@/features/home/components/KitWindow'
import { RankingSection } from '@/features/home/components/RankingSection'
import { Showcase } from '@/features/home/components/Showcase'
import { ShowcaseFilterProvider } from '@/features/home/components/ShowcaseFilter'
import { WhySection } from '@/features/home/components/WhySection'
import { homeFaq } from '@/features/home/domain/faq'
import { deliveryTimeText } from '@/features/settings/domain/store-hours'
import { getSettings } from '@/features/settings/server/queries'
import { safeExternalUrl } from '@/features/shell/domain/footer'
import { env } from '@/lib/env'

/** The home is one address, whatever the query string brings (audit 2026-12-09, E04). */
export const metadata: Metadata = { alternates: { canonical: '/' } }

/** The home page. */
export default async function HomePage() {
  // `next build` has no database: it draws the page empty, and the cache never serves that one (the
  // first visit draws the home again, src/lib/page-cache-handler.mjs).
  const [gameServer, settings] = env.building
    ? [null, null]
    : await Promise.all([getCurrentGameServer(), getSettings()])
  const id = gameServer?.id
  // A database without an active game server (before `pnpm seed`) shows the page without items.
  const [showcase, categories, ranking, kit] = id
    ? await Promise.all([
        getHomeShowcase(id),
        getHomeCategories(id),
        getHomeRanking(id),
        getHomeKit(id),
      ])
    : [[], [], { mode: 'picks' as const, entries: [] }, null]
  const categoryNames = Object.fromEntries(
    categories.map((category) => [category.slug, category.name]),
  )

  return (
    <div className="hm-page">
      <HomeHero gameServerName={gameServer?.name ?? null} kit={kit} />
      <TrustStrip />
      <RankingSection ranking={ranking} />
      <ShowcaseFilterProvider>
        <KitWindow
          kit={kit}
          scene={kit ? <KitScene kit={kit} fit="rs-ks" /> : null}
          categories={categories}
        />
        <Showcase
          cards={showcase.map((card) => ({
            slug: card.slug,
            category: card.category,
            node: <ItemCard card={card} />,
          }))}
          categoryNames={categoryNames}
        />
      </ShowcaseFilterProvider>
      <WhySection />
      <FaqSection
        faq={homeFaq(settings ? deliveryTimeText(settings) : '')}
        whatsappUrl={safeExternalUrl(settings?.whatsappUrl)}
        discordUrl={safeExternalUrl(settings?.discordUrl)}
      />
    </div>
  )
}
