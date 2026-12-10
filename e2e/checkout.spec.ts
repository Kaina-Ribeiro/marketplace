// The purchase up to the order waiting for the Pix (task 3.3): item or kit → login → checkout → order
// page. It runs in projects of its own, one width after the other and after every other file
// (playwright.config.ts), because a purchase changes the stock the catalog tests read. Each test starts
// with no orders and the demo stock. It uses the second server, which has the demo login.
import { expect, test, type Page } from '@playwright/test'
import pg from 'pg'

test.use({ baseURL: 'http://127.0.0.1:3101' })

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

const PEARL = 'perola-de-forca-nivel-4'
const KIT = 'kit-ronin-feminino-completo'
const PEARL_STOCK = 3

const db = new pg.Pool({ connectionString: `${adminBase}/marketplace_e2e`, max: 1 })
let seededStock: { id: number; stock: number }[]

async function reset() {
  await db.query('TRUNCATE orders, last_nicks, rate_limits CASCADE')
  for (const { id, stock } of seededStock) {
    await db.query('UPDATE items SET stock = $2 WHERE id = $1', [id, stock])
  }
}

test.beforeAll(async () => {
  seededStock = (await db.query('SELECT id, stock FROM items')).rows
})
test.beforeEach(reset)
test.afterAll(async () => {
  await reset()
  await db.end()
})

const setStock = (slug: string, stock: number) =>
  db.query('UPDATE items SET stock = $2 WHERE slug = $1', [slug, stock])
const stockOf = async (slug: string): Promise<number> =>
  (await db.query('SELECT stock FROM items WHERE slug = $1', [slug])).rows[0].stock
const kitStocks = async (): Promise<number[]> =>
  (
    await db.query(
      `SELECT piece.stock FROM kit_pieces
       JOIN items kit ON kit.id = kit_pieces.kit_id
       JOIN items piece ON piece.id = kit_pieces.piece_id
       WHERE kit.slug = $1 ORDER BY piece.id`,
      [KIT],
    )
  ).rows.map((row) => row.stock)
const countOrders = async (): Promise<number> =>
  (await db.query('SELECT count(*)::int AS n FROM orders')).rows[0].n

const nick = (page: Page) => page.getByLabel('Nick no Orbelia')
const nickAgain = (page: Page) => page.getByLabel('Digite o nick de novo')
const level20 = (page: Page) => page.getByRole('checkbox', { name: /LV 20/ })
const terms = (page: Page) => page.getByRole('checkbox', { name: /Li e aceito/ })
const pay = (page: Page) => page.getByRole('button', { name: 'Pagar com Pix' })
const alert = (page: Page) => page.locator('main').getByRole('alert')

async function fillLogin(page: Page, email = 'comprador@marketplace.test') {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
}

/** Opens the checkout of an item, logging in on the way. */
async function openCheckout(page: Page, path: string) {
  await page.goto(path)
  await expect(page).toHaveURL(/\/entrar\?/)
  await fillLogin(page)
  await expect(page).toHaveURL(path)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Finalizar compra')
}

async function fillForm(page: Page, name = 'Rafa_OB') {
  await nick(page).fill(name)
  await nickAgain(page).fill(name)
  await level20(page).check()
  await terms(page).check()
}

async function expectToFit(page: Page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  expect(fits, page.url()).toBe(true)
}

test('an item: page, login, checkout and order, with the quantity chosen on the page', async ({
  page,
}) => {
  await page.goto(`/item/${PEARL}`)
  await page.getByRole('button', { name: 'Aumentar a quantidade' }).click()
  await page.locator('main').getByRole('link', { name: 'Comprar agora' }).click()
  await expect(page).toHaveURL(/\/entrar\?/)
  await expect(page.locator('.en-glass')).toContainText('Pérola de Força nível 4')
  await fillLogin(page)

  await expect(page).toHaveURL(`/comprar/${PEARL}?qtd=2`)
  await expect(page).toHaveTitle(/Finalizar compra/)
  const summary = page.getByRole('complementary', { name: 'Seu pedido' })
  await expect(summary).toContainText('Pérola de Força nível 4')
  await expect(summary.locator('.fl-total')).toContainText(/36,00/)
  await expectToFit(page)

  await fillForm(page, ' Rafa_OB ')
  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pague com Pix')
  await expect(page.getByRole('status')).toHaveText('Aguardando pagamento')
  await expect(page.locator('.px-time')).toHaveText(/^\d{2}:\d{2}$/)
  const order = page.getByRole('complementary')
  await expect(order).toContainText('Rafa_OB')
  await expect(order.locator('.fl-total')).toContainText(/36,00/)
  await expectToFit(page)
  expect(await stockOf(PEARL)).toBe(PEARL_STOCK - 2)

  // The nick comes filled in next time; it is still typed twice.
  await page.goto(`/comprar/${PEARL}`)
  await expect(nick(page)).toHaveValue('Rafa_OB')
  await expect(nickAgain(page)).toHaveValue('')
})

test('a kit takes one of every piece', async ({ page }) => {
  const before = await kitStocks()
  await page.goto(`/kit/${KIT}`)
  await page.locator('main').getByRole('link', { name: 'Comprar o kit' }).click()
  await fillLogin(page)
  await expect(page).toHaveURL(`/comprar/${KIT}`)
  await fillForm(page)
  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  await expect(page.getByRole('complementary')).toContainText('Kit Ronin Feminino Completo')
  expect(await kitStocks()).toEqual(before.map((stock) => stock - 1))
})

test('each error of the form says what to do and takes the focus', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)

  await pay(page).click()
  await expect(alert(page)).toHaveText('Confira 3 campos antes de pagar.')
  await expect(nick(page)).toBeFocused()
  await expect(nick(page)).toHaveAccessibleDescription('Digite o nick do personagem.')
  await expect(level20(page)).toHaveAccessibleDescription(
    'Confirme o nível do personagem para continuar.',
  )
  await expect(terms(page)).toHaveAccessibleDescription(
    'Aceite os termos de compra para continuar.',
  )
  await expectToFit(page)

  await nick(page).fill('Rafa_OB')
  await expect(nickAgain(page)).toHaveAccessibleDescription(
    'Digite o nick de novo, igual ao de cima.',
  )
  await nickAgain(page).fill('rafa_ob')
  await expect(nickAgain(page)).toHaveAccessibleDescription('Os dois nicks precisam ser iguais.')
  await pay(page).click()
  await expect(nickAgain(page)).toBeFocused()

  await nickAgain(page).fill('Rafa_OB')
  await expect(page.getByText('Os dois nicks estão iguais.')).toBeVisible()
  await pay(page).click()
  await expect(level20(page)).toBeFocused()
  await level20(page).check()
  await expect(alert(page)).toHaveText('Confira 1 campo antes de pagar.')
  await pay(page).click()
  await expect(terms(page)).toBeFocused()
  expect(await countOrders()).toBe(0)

  await terms(page).check()
  await expect(alert(page)).toBeHidden()
  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
})

test('reading the terms and the refund policy loses nothing that was typed', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await fillForm(page)
  await terms(page).uncheck()
  for (const [name, path] of [
    ['Termos de compra', '/termos'],
    ['Política de reembolso', '/reembolso'],
  ] as const) {
    const opened = page.waitForEvent('popup')
    await page.locator('main').getByRole('link', { name }).click()
    const legal = await opened
    await expect(legal).toHaveURL(path)
    await expect(legal.getByRole('heading', { level: 1 })).toHaveText(name)
    await legal.close()
  }
  await expect(page).toHaveURL(`/comprar/${PEARL}`)
  await expect(nick(page)).toHaveValue('Rafa_OB')
  await expect(nickAgain(page)).toHaveValue('Rafa_OB')
  await expect(level20(page)).toBeChecked()
  // Opening a link is not accepting.
  await expect(terms(page)).not.toBeChecked()
})

test('one click is enough after typing the wrong nick', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await nick(page).fill('Rafa_OB')
  await nickAgain(page).fill('Outro')
  // Leaving the field shows its error, which moves the button.
  await pay(page).click()
  await expect(alert(page)).toHaveText('Confira 3 campos antes de pagar.')
})

test('the whole checkout by keyboard, with the focus always visible', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await nick(page).focus()
  await page.keyboard.type('Rafa_OB')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Rafa_OB')
  await page.keyboard.press('Tab')
  await expect(level20(page)).toBeFocused()
  const ring = page.locator('.co-check', { has: level20(page) })
  await expect(ring).not.toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  for (const name of ['Termos de compra', 'Política de reembolso']) {
    await page.keyboard.press('Tab')
    await expect(page.locator('main').getByRole('link', { name })).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(pay(page)).toBeFocused()
  await expect(pay(page)).not.toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
})

test('sold out: from the start, and while the form was being filled in', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}?qtd=3`)
  await fillForm(page)
  await setStock(PEARL, 2)
  await pay(page).click()
  await expect(alert(page)).toHaveText('Não há mais essa quantidade em estoque.')
  await expect(page.locator('.co-qty output')).toHaveText('2')
  await expect(nick(page)).toHaveValue('Rafa_OB')

  await setStock(PEARL, 0)
  await pay(page).click()
  await expect(alert(page)).toHaveText('Esse item acabou de esgotar.')
  const off = page.getByRole('button', { name: 'Esgotado' })
  await expect(off).toBeDisabled()

  await page.reload()
  await expect(off).toBeDisabled()
  await expect(pay(page)).toHaveCount(0)
  await expectToFit(page)
  expect(await countOrders()).toBe(0)
})

test('a double click is one order', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await fillForm(page)
  await pay(page).dblclick()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  expect(await countOrders()).toBe(1)
  expect(await stockOf(PEARL)).toBe(PEARL_STOCK - 1)
})

test('the answer lost on the way: trying again finds the same order', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await fillForm(page)
  let lost = 0
  await page.route('**/comprar/**', async (route) => {
    if (route.request().method() !== 'POST' || lost > 0) return route.fallback()
    lost += 1
    await route.fetch({ maxRedirects: 0 })
    await route.abort('connectionreset')
  })
  await pay(page).click()
  await expect(alert(page)).toHaveText('Não deu para enviar. Confira a internet e tente de novo.')
  expect(await countOrders()).toBe(1)

  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  expect(await countOrders()).toBe(1)
  expect(await stockOf(PEARL)).toBe(PEARL_STOCK - 1)
})

test('when the time is over the order page says so by itself', async ({ page }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await fillForm(page)
  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  await db.query("UPDATE orders SET expires_at = now() + interval '4 seconds'")
  await page.reload()
  await expect(page.locator('.px-time')).toHaveText(/^00:0\d$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O prazo para pagar acabou')
  await expectToFit(page)
  await page.getByRole('link', { name: 'Voltar ao item' }).click()
  await expect(page).toHaveURL(`/item/${PEARL}`)
})

test("another person's order does not exist", async ({ page, browser }) => {
  await openCheckout(page, `/comprar/${PEARL}`)
  await fillForm(page)
  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  const path = new URL(page.url()).pathname
  // The order passes to someone else, so this buyer is a stranger to it.
  await db.query(
    "UPDATE orders SET buyer_id = (SELECT id FROM users WHERE email = 'dona@marketplace.test')",
  )
  expect((await page.goto(path))?.status()).toBe(404)
  await expect(page.locator('main').getByText('Rafa_OB')).toHaveCount(0)

  const visitor = await browser.newPage()
  await visitor.goto(new URL(path, page.url()).href)
  await expect(visitor).toHaveURL(/\/entrar\?/)
  await visitor.close()
})

test('with "reduzir movimento" nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openCheckout(page, `/comprar/${PEARL}`)
  await fillForm(page)
  const moving = () => page.evaluate(() => document.getAnimations().length)
  expect(await moving()).toBe(0)
  await pay(page).click()
  await expect(page).toHaveURL(/\/pedido\/\d+\/pix$/)
  await expect(page.getByRole('status')).toBeVisible()
  expect(await moving()).toBe(0)
})
