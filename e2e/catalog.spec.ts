// The catalog, the item page and the kit page (task 1.6) with the demo data, at a phone width
// (375 px) and a desktop width (1440 px): from the home to an item, filters that live in the
// address, the empty and sold-out states, the kit, real 404s, the theme on every one of them, and no
// made-up number outside demo mode.
import { expect, test, type Page } from '@playwright/test'

const PEARL = { name: 'Pérola de Força nível 4', url: '/item/perola-de-forca-nivel-4' }
const KIT = { name: 'Kit Ronin Feminino Completo', url: '/kit/kit-ronin-feminino-completo' }

const cards = (page: Page) => page.locator('.ct-grid a.icard')
const count = (page: Page) => page.locator('.vcount')
const heading = (page: Page) => page.getByRole('heading', { level: 1 })

/** The prices on screen, in order, in cents. */
async function prices(page: Page): Promise<number[]> {
  const texts = await cards(page).locator('.pr').allTextContents()
  return texts.map((text) => Number(text.replace(/\D/g, '')))
}

test('from the home search to the catalog to an item', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('perola nivel')
  await page.getByRole('searchbox').press('Enter')

  await expect(page).toHaveURL(/\/itens\?q=/)
  await expect(page).toHaveTitle('Todos os itens | Baú Estelar')
  await expect(page.getByRole('searchbox')).toHaveValue('perola nivel')
  await expect(count(page)).toHaveText('3 itens à venda')

  await cards(page).filter({ hasText: PEARL.name }).click()
  await expect(page).toHaveURL(PEARL.url)
  await expect(heading(page)).toHaveText(PEARL.name)
  await expect(page).toHaveTitle(`${PEARL.name} | Baú Estelar`)
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /^Pérola de Força nível 4 por R\$\s18,00 no Pix\./,
  )

  // The category over the name leads back to the catalog, already filtered.
  await page
    .getByRole('navigation', { name: 'Você está em' })
    .getByRole('link', { name: 'Pérolas' })
    .click()
  await expect(page).toHaveURL('/itens?categoria=perolas')
  await expect(count(page)).toHaveText('3 itens à venda')
})

test('the home leads to the item, kit and catalog pages', async ({ page }) => {
  await page.goto('/')
  const ranking = page.locator('#mais')
  await expect(ranking.getByRole('link', { name: 'Comprar agora' })).toHaveAttribute(
    'href',
    '/item/cristais-pacote-com-1000',
  )
  await expect(ranking.locator(`a[href="${PEARL.url}"]`)).toBeVisible()
  await expect(ranking.locator('a[href="/itens"]').first()).toBeVisible()
  await expect(page.locator('#vitrine a.icard').first()).toHaveAttribute('href', /^\/item\//)
  for (const chip of ['Cristais', 'Pérolas', 'Pets'])
    await expect(page.locator('[data-hero]').getByRole('link', { name: chip })).toHaveAttribute(
      'href',
      /^\/itens\?/,
    )
  await page.locator('#cats').getByRole('link', { name: 'Ver o kit' }).click()
  await expect(heading(page)).toHaveText(KIT.name)
})

test('filters combine, live in the address and come back with the history', async ({ page }) => {
  await page.goto('/itens')
  await expect(count(page)).toHaveText('24 itens à venda')

  await page.locator('.ct-cats').getByRole('link', { name: 'Pérolas' }).click()
  await expect(page).toHaveURL('/itens?categoria=perolas')
  await expect(count(page)).toHaveText('3 itens à venda')

  await page.locator('.ct-qs').getByRole('link', { name: 'Excelente' }).click()
  await expect(page).toHaveURL('/itens?categoria=perolas&qualidade=excelente')
  await expect(count(page)).toHaveText('2 itens à venda')

  await page.getByLabel('Ordenar por').selectOption('Menor preço')
  await expect(page).toHaveURL('/itens?categoria=perolas&qualidade=excelente&ordem=menor-preco')
  await expect.poll(() => prices(page)).toEqual([900, 1800])
  await page.getByLabel('Ordenar por').selectOption('Maior preço')
  await expect.poll(() => prices(page)).toEqual([1800, 900])

  await page.goBack()
  await expect.poll(() => prices(page)).toEqual([900, 1800])
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL('/itens?categoria=perolas')
  await expect(count(page)).toHaveText('3 itens à venda')
  await page.goForward()
  await expect(count(page)).toHaveText('2 itens à venda')

  // Each pill takes off its own filter.
  await page.getByRole('link', { name: 'Tirar o filtro de categoria' }).click()
  await expect(page).toHaveURL('/itens?qualidade=excelente')
  await page.getByRole('link', { name: 'Tirar o filtro de qualidade' }).click()
  await expect(count(page)).toHaveText('24 itens à venda')
})

test('a shared address opens the same list, and unknown values are ignored', async ({ page }) => {
  await page.goto('/itens?categoria=perolas&qualidade=epico&q=super&ordem=menor-preco')
  await expect(count(page)).toHaveText('1 item à venda')
  await expect(page.getByLabel('Ordenar por')).toHaveValue('price-asc')
  await expect(page.locator('.vpill')).toHaveCount(3)

  const response = await page.goto('/itens?categoria=nada&qualidade=lendario&ordem=%00&q=&q=%00')
  expect(response!.status()).toBe(200)
  await expect(page.locator('.ct-grid, .ct-empty')).toBeVisible()
})

test('the search follows the typing and keeps one step in the history', async ({ page }) => {
  await page.goto('/itens')
  await page.getByRole('searchbox').pressSequentially('ronin', { delay: 40 })
  await expect(page).toHaveURL('/itens?q=ronin')
  await expect(page.locator('.vpill')).toContainText('“ronin”')
  await expect(page.getByRole('searchbox')).toHaveValue('ronin')
  await page.goBack()
  await expect(page).toHaveURL('/itens')
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(count(page)).toHaveText('24 itens à venda')
})

test('coming back from an item keeps the place in the results of a search', async ({ page }) => {
  await page.goto('/itens?q=perola')
  await expect(count(page)).toBeInViewport()
  const card = cards(page).last()
  await card.scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 100))
  const before = await page.evaluate(() => window.scrollY)
  await card.click()
  await expect(page).toHaveURL(/\/item\//)
  await page.goBack()
  await expect(count(page)).toHaveText(/à venda/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(before, -1)
})

test('an empty list says so and leads back to everything', async ({ page }) => {
  await page.goto('/itens?categoria=kits&qualidade=comum')
  await expect(page.getByText('Nenhum item desse tipo à venda agora.')).toBeVisible()
  await page.goto('/itens?q=nao-existe-mesmo')
  await expect(page.getByText('Nenhum item com esse nome à venda agora.')).toBeVisible()
  await page.locator('.ct-empty').getByRole('link', { name: 'Ver todos os itens' }).click()
  await expect(page).toHaveURL('/itens')
  await expect(count(page)).toHaveText('24 itens à venda')
})

test('the quantity stops at the stock and changes the total', async ({ page }) => {
  await page.goto(PEARL.url)
  const isPhone = page.viewportSize()!.width < 900
  const total = page.locator(isPhone ? '.it-bar .pr' : '.it-tcol .pr')
  const more = page.getByRole('button', { name: 'Aumentar a quantidade' })
  const less = page.getByRole('button', { name: 'Diminuir a quantidade' })
  await expect(less).toBeDisabled()
  await more.click()
  await more.click()
  await expect(more).toBeDisabled() // 3 left
  await expect(total).toHaveText(/54,00/)
  await less.click()
  await expect(total).toHaveText(/36,00/)
})

test('a sold-out item keeps its page, without a buy button', async ({ page }) => {
  const response = await page.goto('/item/e2e-esgotado')
  expect(response!.status()).toBe(200)
  const soldOut = page.locator('button:visible', { hasText: 'Esgotado' })
  await expect(soldOut).toHaveCount(1)
  await expect(soldOut).toBeDisabled()
  await expect(
    page.locator('.it-offmsg:visible, .it-bmsg:visible', { hasText: 'repõem o estoque' }),
  ).toHaveCount(1)
  await expect(page.getByText('Comprar agora')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Aumentar a quantidade' })).toHaveCount(0)
})

test('the kit page shows its pieces and what it saves', async ({ page }) => {
  await page.goto(KIT.url)
  await expect(heading(page)).toHaveText(KIT.name)
  await expect(page.locator('.kt-was')).toContainText('90,00')
  await expect(page.locator('.kt-now')).toContainText('69')
  await expect(page.getByText(/Você economiza R\$\s20,01/)).toBeVisible()
  await expect(page.locator('.kt-piece')).toHaveCount(3)
  for (const name of ['Roupa Ronin', 'Chapéu Ronin', 'Super Faca do Ronin'])
    await expect(page.locator('.kt-piece').filter({ hasText: name })).toBeVisible()
})

test('unknown, inactive and misplaced addresses are real 404s, in the saved theme', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  for (const url of [
    '/item/nao-existe',
    '/item/e2e-inativo',
    '/item/kit-ronin-feminino-completo',
    '/kit/nao-existe',
    '/kit/perola-de-forca-nivel-4',
    '/item/%00',
  ]) {
    const response = await page.goto(url)
    expect(response!.status(), url).toBe(404)
    await expect(heading(page)).toHaveText('Página não encontrada')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  }
})

test('a page that fails shows the error page in the saved theme', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  const response = await page.goto('/item/e2e-com-erro')
  expect(response!.status()).toBe(500)
  await expect(heading(page)).toHaveText('Algo deu errado')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: 'Mudar para o modo claro' })).toBeVisible()
})

test('the three pages fit the screen in both themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme)
    for (const url of [PEARL.url, KIT.url, '/itens', '/itens?categoria=kits&qualidade=comum']) {
      await page.goto(url)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
      expect(fits, `${url} ${theme}`).toBe(true)
    }
  }
})

test('without demo mode, no rating or weekly sale appears anywhere', async ({ page }) => {
  // The e2e server runs with DEMO_MODE=0 (playwright.config.ts), like a real store.
  for (const url of ['/', '/itens', PEARL.url, KIT.url]) {
    await page.goto(url)
    await expect(heading(page)).toBeVisible()
    await expect(page.locator('.star, .of-rate, .it-rline, .mv, .wk, .hm-row-w'), url).toHaveCount(
      0,
    )
    if (url === PEARL.url || url === KIT.url)
      await expect(page.locator('.it-stats li'), url).toHaveCount(1)
    await expect(page.locator('main'), url).not.toContainText(
      /na semana|vendido da semana|últimos 7 dias|segunda-feira|\d avaliaç/i,
    )
  }
})
