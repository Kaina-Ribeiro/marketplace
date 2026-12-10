// One item (task 1.6): Item.dc.html from 600 px, ItemCelular.dc.html below. An unknown or inactive
// slug, or a kit's, answers 404 with the site's not-found page. Kept between visits (src/lib/store-cache.ts).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ItemDetail } from '@/features/catalog/components/ItemDetail'
import { ProductData } from '@/features/catalog/components/ProductData'
import { itemHref, itemSummary } from '@/features/catalog/domain/item-page'
import { getItemPage, getMoreItems } from '@/features/catalog/server/item-page'
import { getCurrentGameServer } from '@/features/game-servers/server/queries'
import { ItemReviews } from '@/features/reviews/components/ItemReviews'
import { getItemReviews } from '@/features/reviews/server/queries'
import { deliveryTimeText } from '@/features/settings/domain/store-hours'
import { getSettings } from '@/features/settings/server/queries'
import { env } from '@/lib/env'
// Its screen's stylesheets, on top of index.css (src/styles/index.css says why).
import '@/styles/reviews.css'

/**
 * No slug at `next build`, which has no database: each one is drawn on its first visit and kept from then on
 * (src/lib/store-cache.ts), an unknown one as its 404.
 */
export function generateStaticParams(): { slug: string }[] {
  return []
}

/** Title and description from the item's own data. */
export async function generateMetadata({ params }: PageProps<'/item/[slug]'>): Promise<Metadata> {
  const [{ slug }, gameServer] = await Promise.all([params, getCurrentGameServer()])
  const item = gameServer && (await getItemPage(gameServer.id, 'item', slug))
  return item
    ? {
        title: item.name,
        description: itemSummary(item),
        alternates: { canonical: itemHref(item) },
      }
    : {}
}

/** The item page. */
export default async function ItemRoute({ params }: PageProps<'/item/[slug]'>) {
  const [{ slug }, gameServer, settings] = await Promise.all([
    params,
    getCurrentGameServer(),
    getSettings(),
  ])
  const item = gameServer && (await getItemPage(gameServer.id, 'item', slug))
  if (!item) notFound()
  const [more, list] = await Promise.all([
    getMoreItems(gameServer.id, item),
    getItemReviews(item.id),
  ])
  return (
    <>
      <ProductData item={item} siteUrl={env.siteUrl} />
      <ItemDetail
        item={item}
        more={more}
        reviews={<ItemReviews kind="item" count={item.rating?.count ?? 0} {...list} />}
        deliveryTimeText={settings ? deliveryTimeText(settings) : ''}
      />
    </>
  )
}
