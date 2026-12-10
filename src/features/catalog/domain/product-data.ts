// Structured data of the item and kit pages (audit 2026-12-09, E05): a schema.org Product with one Offer,
// so a search result can show the price and whether it is in stock. Pure; ProductData draws it.
import { itemHref } from './item-page'

/** What the structured data needs of an item or kit page. */
export type ProductFacts = {
  kind: 'item' | 'kit'
  slug: string
  name: string
  priceCents: number
  availableStock: number
  sellerName: string
  category: { name: string }
  image: { full: string } | null
}

/** The Product, with absolute addresses (the data is read outside the page). */
export function productData(item: ProductFacts, siteUrl: string) {
  const url = `${siteUrl}${itemHref(item)}`
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: item.name,
    url,
    ...(item.image ? { image: `${siteUrl}${item.image.full}` } : {}),
    category: item.category.name,
    offers: {
      '@type': 'Offer',
      price: (item.priceCents / 100).toFixed(2),
      priceCurrency: 'BRL',
      availability: `https://schema.org/${item.availableStock > 0 ? 'InStock' : 'OutOfStock'}`,
      url,
      seller: { '@type': 'Person', name: item.sellerName },
    },
  }
}

/** Characters that could end the <script> or start markup inside it, and the two JS line breaks. */
const UNSAFE = /[<>&\u2028\u2029]/g

/**
 * The JSON to put inside `<script type="application/ld+json">`. A name is typed by a person, so every
 * `<`, `>` and `&` leaves as a `\u` escape: the JSON reads the same and the HTML can never see a tag.
 */
export function productDataScript(item: ProductFacts, siteUrl: string): string {
  return JSON.stringify(productData(item, siteUrl)).replace(
    UNSAFE,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
}
