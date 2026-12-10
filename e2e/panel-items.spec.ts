// The server side of the panel's items (task 4.3) on the production build, before it has screens: a photo
// over the 10 MB that Next.js keeps of a body when a proxy runs, and the shop keeping its pages (task 6.4).
import { expect, test } from '@playwright/test'
import pg from 'pg'
import sharp from 'sharp'

const site = 'http://127.0.0.1:3101'
test.use({ baseURL: site })
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'No screen to check at another width')
})

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

test('the seller sends a photo of 11 MB, and the shop serves it', async ({ page }) => {
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill('lumi@marketplace.test')
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
  await expect(page).toHaveURL('/painel')

  // Noise does not compress, so the file is as large as a photo straight from a camera.
  const noise = { type: 'gaussian', mean: 128, sigma: 60 } as const
  const photo = await sharp({
    create: { width: 2000, height: 2000, channels: 3, background: '#000', noise },
  })
    .png()
    .toBuffer()
  expect(photo.byteLength).toBeGreaterThan(10.5 * 1024 * 1024)
  expect(photo.byteLength).toBeLessThan(12 * 1024 * 1024)
  const send = (headers: Record<string, string>) =>
    page.request.post('/api/items/photos', { data: photo, headers })
  const sent = await send({ 'sec-fetch-site': 'same-origin' })
  expect(sent.status()).toBe(201)
  const { thumb } = await sent.json()
  const served = await page.request.get(thumb)
  expect(served.headers()['content-type']).toBe('image/webp')

  expect((await send({ 'sec-fetch-site': 'cross-site' })).status()).toBe(403)
  await page.context().clearCookies()
  expect((await send({ 'sec-fetch-site': 'same-origin' })).status()).toBe(401)
})

// A change through the panel shows at once: panel.spec.ts, "the seller changes an item in the bag".
test('the shop keeps an item page, and a change straight in the database waits for its renewal', async ({
  page,
}) => {
  const db = new pg.Client({ connectionString: `${adminBase}/marketplace_e2e` })
  await db.connect()
  const setPrice = (cents: number) =>
    db.query("UPDATE items SET price_cents = $1 WHERE slug = 'e2e-esgotado'", [cents])
  try {
    await page.goto('/item/e2e-esgotado')
    await expect(page.getByRole('main')).toContainText('1,00')
    const again = await page.request.get('/item/e2e-esgotado')
    expect(again.headers()['x-nextjs-cache']).toBe('HIT')
    // Only a shared cache may keep it, never the browser: no `stale-while-revalidate` (next.config.ts).
    expect(again.headers()['cache-control']).toBe('s-maxage=60')
    // Nothing of the app wrote it, so nothing renews the page before STORE_REVALIDATE (src/lib/store-cache.ts).
    await setPrice(4321)
    await page.reload()
    await expect(page.getByRole('main')).toContainText('1,00')
    await expect(page.getByRole('main')).not.toContainText('43,21')
  } finally {
    await setPrice(100)
    await db.end()
  }
})
