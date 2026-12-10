// The store in the hand: an iPhone (WebKit, the engine of every browser there) and an Android phone
// (Chromium), both with touch, their real sizes and the fonts' real widths. Only what a phone changes is
// here; the rest of the suite covers the rules at 375 px. The purchase writes orders and stock, so these
// projects run last, one phone after the other (playwright.config.ts).
import { expect, test, type Page } from '@playwright/test'
import pg from 'pg'
import { openPanel } from './open-panel'
import { runOnE2eDatabase } from './seed-database'

test.use({ baseURL: 'http://127.0.0.1:3101' })

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')
const db = new pg.Pool({ connectionString: `${adminBase}/marketplace_e2e`, max: 1 })

const PEARL = 'perola-de-forca-nivel-4'

/** Back to the demo stock and orders, which the purchase tests of the other projects may have left changed. */
async function reset() {
  await db.query('TRUNCATE orders, last_nicks, rate_limits CASCADE')
  runOnE2eDatabase('pnpm seed')
}
test.beforeAll(reset)
// The buyer may have only one order waiting for the Pix: the one of an earlier test, or
// of a first try of this one, expired two days ago, which no count sees.
test.beforeEach(async () => {
  await db.query(
    "UPDATE orders SET status = 'expired', expires_at = now() - interval '2 days' WHERE status = 'awaiting_payment'",
  )
})
test.afterAll(async () => {
  await reset()
  await db.end()
})

async function expectToFit(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(extra, `${page.url()} scrolls sideways`).toBeLessThanOrEqual(0)
}

/** Under 16 px, the iPhone zooms the page in when the field gets the focus, and does not zoom back. */
async function expectNoZoomOnFocus(page: Page) {
  const small = await page
    .locator('input:visible, select:visible, textarea:visible')
    .evaluateAll((fields) =>
      fields
        .filter((field) => !['checkbox', 'radio'].includes((field as HTMLInputElement).type))
        .filter((field) => parseFloat(getComputedStyle(field).fontSize) < 16)
        .map((field) => field.outerHTML.slice(0, 80)),
    )
  expect(small, page.url()).toEqual([])
}

/** The controls in `selector` that a finger misses: 44 px around the middle of each one have to be its own. */
const missedByFinger = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((controls) =>
    controls
      .filter((control) => {
        control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
        const box = control.getBoundingClientRect()
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
        return [-21, 21].some((far) => !control.contains(document.elementFromPoint(x, y + far)))
      })
      .map((control) => control.textContent || control.getAttribute('aria-label')),
  )

/** The JavaScript of the next pages takes a second more, as on a bad connection. */
const slowDown = (page: Page) =>
  page.route('**/_next/static/**/*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    await route.continue()
  })

test('every public page fits the phone and no field zooms it', async ({ page }) => {
  for (const path of [
    '/',
    '/itens',
    '/itens?q=xyzxyz',
    `/item/${PEARL}`,
    '/kit/kit-ronin-feminino-completo',
    '/entrar',
    '/termos',
    '/reembolso',
    '/privacidade',
    '/nao-existe',
  ]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectToFit(page)
    await expectNoZoomOnFocus(page)
  }
})

test('the searches and the sort box do not zoom the smallest phone or a tablet on its side', async ({
  page,
}) => {
  for (const width of [320, 1180]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/', '/itens']) {
      await page.goto(path)
      await expectToFit(page)
      await expectNoZoomOnFocus(page)
    }
  }
})

test('a finger does not miss the small buttons', async ({ page }) => {
  await page.goto('/')
  expect(await missedByFinger(page, '.hm-chips .chip')).toEqual([])
  await page.goto('/itens?q=xyzxyz')
  expect(await missedByFinger(page, '.ct-chip, .ct-qb, .vchip')).toEqual([])
})

test('what is filled in before the page answers is not lost', async ({ page }) => {
  await page.goto(`/entrar?voltar=/comprar/${PEARL}`)
  await page.getByLabel('E-mail').fill('comprador@marketplace.test')
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).tap()
  await expect(page).toHaveURL(`/comprar/${PEARL}`)
  expect(await missedByFinger(page, '.co-qty button')).toEqual([])

  await slowDown(page)
  await page.goto(`/comprar/${PEARL}`, { waitUntil: 'commit' })
  await page.getByLabel('Nick no Orbelia').fill('Cedo_OB')
  await page.getByLabel('Digite o nick de novo').fill('Cedo_OB')
  for (const name of [/LV 20/, /Li e aceito/])
    await page.getByRole('checkbox', { name }).check({ force: true })
  await expect(page.getByText('Os dois nicks estão iguais.')).toBeVisible()
  await page.getByRole('button', { name: 'Pagar com Pix' }).tap()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)

  await page.goto('/itens', { waitUntil: 'commit' })
  await page.getByRole('searchbox').fill('perola')
  await expect(page).toHaveURL(/q=perola/)
})

test('in the panel too', async ({ page }) => {
  await openPanel(page)
  await slowDown(page)
  await page.goto('/painel?ver=todos', { waitUntil: 'commit' })
  await page.getByLabel('Buscar pedido').fill('rafa')
  await expect(page).toHaveURL(/busca=rafa/)

  await page.goto('/painel/itens/novo', { waitUntil: 'commit' })
  await page.getByLabel('Nome do item').fill('Espada cedo')
  await page.getByLabel('Categoria').selectOption({ label: 'Armas' })
  await page.getByRole('radio', { name: 'Raro' }).check({ force: true })
  // The card of "Como fica na loja" shows what the form knows.
  const card = page.locator('.pn-show .icard.q-ra')
  await expect(card).toContainText('Espada cedo')
  await expect(card).toContainText('Armas')
})

test('the menu opens, leads to a section and closes, by touch', async ({ page }) => {
  await page.goto('/itens')
  const header = page.getByRole('banner')
  const menu = header.getByRole('navigation', { name: 'Menu', exact: true })
  await header.getByRole('button', { name: 'Abrir o menu' }).tap()
  await expect(menu.getByRole('link', { name: 'Como funciona' })).toBeVisible()
  await expectToFit(page)
  await header.getByRole('button', { name: 'Fechar o menu' }).tap()
  await expect(menu).toBeHidden()

  await header.getByRole('button', { name: 'Abrir o menu' }).tap()
  await menu.getByRole('link', { name: 'Como funciona' }).tap()
  await expect(page).toHaveURL(/\/#como$/)
  await expect(menu).toBeHidden()

  // Again, with the address already in the bar: the section lands at its margin, not the height of the
  // menu lower (the menu closes above the page, and Safari has no scroll anchoring to make up for it).
  const offLanding = () =>
    page.evaluate(() => {
      const section = document.getElementById('como')!
      const margin = parseFloat(getComputedStyle(section).scrollMarginTop)
      return section.getBoundingClientRect().top - margin
    })
  await expect.poll(offLanding).toBeCloseTo(0, 0)
  await page.evaluate(() => window.scrollTo(0, 0))
  await header.getByRole('button', { name: 'Abrir o menu' }).tap()
  await menu.getByRole('link', { name: 'Como funciona' }).tap()
  await expect(menu).toBeHidden()
  await expect.poll(offLanding).toBeCloseTo(0, 0)
})

test('a touch leaves nothing as if a mouse were over it', async ({ page }) => {
  // On its side the phone is wide enough for the tip of the cards, which is for a mouse.
  const upright = page.viewportSize()!
  await page.setViewportSize({ width: upright.height, height: upright.width })
  for (const path of ['/', '/itens']) {
    await page.goto(path)
    const card = page.locator('a.icard:visible').first()
    await card.evaluate((link) => link.addEventListener('click', (event) => event.preventDefault()))
    const border = await card.evaluate((link) => getComputedStyle(link).borderColor)
    await card.tap()
    await expect(card.locator('.itip')).toBeHidden()
    expect(await card.evaluate((link) => getComputedStyle(link).borderColor)).toBe(border)
  }
  await page.setViewportSize(upright)
  await page.goto('/itens')
  await expect(page.getByText('Passe o mouse')).toBeHidden()

  await page.goto(`/item/${PEARL}`)
  const more = page.getByRole('button', { name: 'Aumentar a quantidade' })
  const background = await more.evaluate((button) => getComputedStyle(button).backgroundColor)
  await more.tap()
  await page.waitForTimeout(400) // longer than the transition of the button
  expect(await more.evaluate((button) => getComputedStyle(button).backgroundColor)).toBe(background)
})

test('"Ver o kit" opens the kit at every size of phone and tablet', async ({ page }) => {
  for (const width of [390, 440, 768, 863]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await page.getByRole('link', { name: 'Ver o kit' }).tap()
    await expect(page).toHaveURL('/kit/kit-ronin-feminino-completo')
  }
})

test('from the search of the home to the Pix, by touch', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').tap()
  await page.getByRole('searchbox').fill('perola nivel')
  await page.locator('main').getByRole('button', { name: 'Buscar' }).tap()
  await expect(page).toHaveURL(/\/itens\?q=/)
  // On a phone the results are under the fold: the page goes to them, and a screen reader says how many.
  const found = page.locator('.vcount')
  await expect(found).toBeInViewport()
  await expect(found).toBeFocused()
  await expect(page.locator('.ct-grid a.icard').first()).toBeInViewport({ ratio: 0.9 })
  await page.locator('.ct-grid a.icard').filter({ hasText: 'Pérola de Força nível 4' }).tap()
  await expect(page).toHaveURL(`/item/${PEARL}`)

  await page.getByRole('button', { name: 'Aumentar a quantidade' }).tap()
  await page.getByRole('link', { name: 'Comprar agora' }).first().tap()
  await expect(page).toHaveURL(/\/entrar\?/)
  await page.getByLabel('E-mail').fill('comprador@marketplace.test')
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).tap()

  await expect(page).toHaveURL(`/comprar/${PEARL}?qtd=2`)
  await expectToFit(page)
  await expectNoZoomOnFocus(page)
  await page.getByLabel('Nick no Orbelia').fill('Rafa_OB')
  await page.getByLabel('Digite o nick de novo').fill('Rafa_OB')
  await page
    .locator('.co-check')
    .filter({ hasText: 'LV 20' })
    .tap({ position: { x: 24, y: 24 } })
  await page
    .locator('.co-check')
    .filter({ hasText: 'Li e aceito' })
    .tap({ position: { x: 24, y: 24 } })
  await page.getByRole('button', { name: 'Pagar com Pix' }).tap()

  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pague com Pix')
  await expectToFit(page)

  await page.goto('/minhas-compras')
  await expectToFit(page)
  await page.getByRole('link', { name: /Enviado no correio do jogo/ }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pedido')
  await expectToFit(page)
  await expectNoZoomOnFocus(page)

  await page.goto('/minhas-compras')
  await page
    .getByRole('link', { name: /Entregue/ })
    .first()
    .tap()
  await page.getByRole('button', { name: 'Avaliar o item' }).tap()
  await page.locator('.pd-star').nth(3).tap()
  await expect(page.getByRole('radio', { name: '4 estrelas' })).toBeChecked()
  await expectToFit(page)
  await expectNoZoomOnFocus(page)
  // A word without spaces breaks inside the field, which stays inside its card.
  await page.getByLabel('Comentário').fill('k'.repeat(60))
  const right = (selector: string) =>
    page.locator(selector).evaluate((box) => box.getBoundingClientRect().right)
  expect(await right('.pd-rta')).toBeLessThan(await right('.pd-track'))
  await expectToFit(page)
})
