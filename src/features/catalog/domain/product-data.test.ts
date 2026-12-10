import { describe, expect, it } from 'vitest'
import { productData, productDataScript } from './product-data'

const site = 'https://marketplace.example'
const item = {
  kind: 'item' as const,
  slug: 'perola-4',
  name: 'Pérola de Força nível 4',
  priceCents: 1250,
  availableStock: 3,
  quality: 'epic' as const,
  sellerName: 'Lumi',
  category: { name: 'Pérolas' },
  image: { thumb: '/imagens/a/thumb.webp', full: '/imagens/a/full.webp' },
}

describe('productData', () => {
  it('describes the item as a Product with one Offer: name, price in reais and stock', () => {
    const data = productData(item, site)
    expect(data).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Pérola de Força nível 4',
      url: `${site}/item/perola-4`,
      image: `${site}/imagens/a/full.webp`,
      category: 'Pérolas',
      offers: {
        '@type': 'Offer',
        price: '12.50',
        priceCurrency: 'BRL',
        availability: 'https://schema.org/InStock',
        url: `${site}/item/perola-4`,
        seller: { '@type': 'Person', name: 'Lumi' },
      },
    })
  })

  it('says out of stock with no unit, points a kit at /kit/ and leaves out a missing photo', () => {
    const data = productData({ ...item, kind: 'kit', availableStock: 0, image: null }, site)
    expect(data.offers.availability).toBe('https://schema.org/OutOfStock')
    expect(data.url).toBe(`${site}/kit/perola-4`)
    expect(data).not.toHaveProperty('image')
  })
})

describe('productDataScript', () => {
  it('escapes what a person typed so it cannot close the script or open a tag', () => {
    const script = productDataScript(
      {
        ...item,
        name: '</script><script>alert(1)</script> & \u2028',
        sellerName: '<b>Lumi</b>',
      },
      site,
    )
    expect(script).not.toMatch(/[<>&\u2028\u2029]/)
    expect(JSON.parse(script).name).toBe('</script><script>alert(1)</script> & \u2028')
    expect(JSON.parse(script).offers.seller.name).toBe('<b>Lumi</b>')
  })
})
