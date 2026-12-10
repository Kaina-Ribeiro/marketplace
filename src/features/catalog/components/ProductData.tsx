// The structured data of an item or kit page (audit 2026-12-09, E05). A data block, never run by the
// browser, so the CSP does not apply to it; the text inside is escaped by productDataScript().
import { productDataScript, type ProductFacts } from '../domain/product-data'

/** `<script type="application/ld+json">` with the item's Product and Offer. */
export function ProductData({ item, siteUrl }: { item: ProductFacts; siteUrl: string }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: productDataScript(item, siteUrl) }}
    />
  )
}
