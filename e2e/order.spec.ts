// The order after the payment and "Minhas compras" (task 4.2): the buyer and the seller talk inside the
// order, each logged in with the demo account. These tests change the demo orders, so they run in projects
// of their own, one width after the other (playwright.config.ts), and each one starts with the orders as
// the seed leaves them. They use the second server, which has the demo login.
import { request } from 'node:http'
import { expect, test, type Browser, type Page } from '@playwright/test'
import pg from 'pg'
import sharp from 'sharp'
import { runOnE2eDatabase } from './seed-database'

const site = 'http://127.0.0.1:3101'
test.use({ baseURL: site })

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')
const db = new pg.Pool({ connectionString: `${adminBase}/marketplace_e2e`, max: 1 })

const BUYER = 'comprador@marketplace.test'
const SELLER = 'lumi@marketplace.test'
/** She also buys; the seller's menu has no purchases. */
const OWNER = 'dona@marketplace.test'
const PEARL = 'Pérola de Força nível 4'

/** The number of the demo order in this state; the demo has one shipped and one paid. */
const numberOf = async (status: 'shipped' | 'paid'): Promise<number> =>
  (await db.query('SELECT number FROM orders WHERE status = $1', [status])).rows[0].number

const setHours = (opens: number, closes: number) =>
  db.query('UPDATE settings SET opens_at_hour = $1, closes_at_hour = $2', [opens, closes])

test.beforeEach(async () => {
  await db.query('TRUNCATE orders, rate_limits CASCADE')
  runOnE2eDatabase('pnpm seed')
  // The store is open at any time the tests run.
  await setHours(0, 24)
})
test.afterAll(async () => {
  await setHours(9, 23)
  await db.end()
})

const header = (page: Page) => page.getByRole('banner')
const log = (page: Page) => page.getByRole('log')
const field = (page: Page) => page.getByLabel(/^Mensagem para o/)
const confirm = (page: Page) => page.getByRole('button', { name: 'Confirmar que recebi' })
const chip = (page: Page) => page.locator('.pd-head .pd-chip')

async function openPhoneMenu(page: Page) {
  const button = header(page).getByRole('button', { name: 'Abrir o menu' })
  if (await button.isVisible()) await button.click()
}

async function fillLogin(page: Page, email: string) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
}

/** Logs in from the home, by the menu, as a person does. */
async function logIn(page: Page, email: string) {
  await page.goto('/')
  await openPhoneMenu(page)
  await header(page).getByRole('link', { name: 'Entrar com Discord' }).click()
  await fillLogin(page, email)
  await expect(page).toHaveURL(email === BUYER ? '/' : '/painel')
}

/** Logs in and opens "Minhas compras" by the menu. */
async function openPurchases(page: Page, email: string) {
  await logIn(page, email)
  if (email !== BUYER) await page.goto('/') // the panel has its own menu
  await openPhoneMenu(page)
  await header(page).getByRole('link', { name: 'Minhas compras' }).click()
  await expect(page).toHaveURL('/minhas-compras')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Minhas compras')
}

/** The seller in a browser of their own. The panel's own page is in e2e/panel.spec.ts. */
async function openAsSeller(browser: Browser, size: Page, path: string) {
  const context = await browser.newContext({ baseURL: site, viewport: size.viewportSize() })
  const page = await context.newPage()
  await page.goto(path)
  await fillLogin(page, SELLER)
  await expect(page).toHaveURL(path)
  return page
}

async function expectToFit(page: Page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  expect(fits, page.url()).toBe(true)
}

test('the buyer writes, the seller answers, and the buyer confirms the delivery', async ({
  page,
  browser,
}) => {
  const path = `/pedido/${await numberOf('shipped')}`
  await openPurchases(page, BUYER)
  await expect(page.getByText('4 pedidos')).toBeAttached()
  await expectToFit(page)
  await page.getByRole('link', { name: PEARL }).click()
  await expect(page).toHaveURL(path)
  await expect(chip(page)).toHaveText('Enviado no correio do jogo')
  await expectToFit(page)

  // Text stays text: what looks like HTML is shown as typed.
  await field(page).fill('Chegou <b>certinho</b>?')
  await page.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(log(page)).toContainText('Chegou <b>certinho</b>?')
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  await expect(field(page)).toHaveValue('')

  const seller = await openAsSeller(browser, page, path)
  await expect(log(seller)).toContainText('Chegou <b>certinho</b>?')
  await expect(log(seller)).toContainText(/Rafa_OB · \d\d:\d\d/)
  // The confirmation is the buyer's.
  await expect(confirm(seller)).toHaveCount(0)
  await field(seller).fill('Chegou sim, pode abrir o correio.')
  await field(seller).press('Enter')

  // Nobody reloads: each page asks for what is new.
  await expect(log(page)).toContainText('Chegou sim, pode abrir o correio.', { timeout: 10_000 })
  await expect(log(page).getByText('Chegou <b>certinho</b>?')).toHaveCount(1)

  await confirm(page).click()
  await expect(chip(page)).toHaveText('Entregue')
  await expect(confirm(page)).toHaveCount(0)
  await expect(page.getByText('Item entregue no correio')).toBeVisible()
  await expect(log(page).getByText('Entregue', { exact: true })).toHaveCount(1)
  await expect(chip(seller)).toHaveText('Entregue', { timeout: 10_000 })
  await expect(log(seller).getByText('Entregue', { exact: true })).toHaveCount(1)
  await seller.context().close()
})

/** Opens the demo order that was shipped, as its buyer. */
async function openOrder(page: Page): Promise<number> {
  await openPurchases(page, BUYER)
  await page.getByRole('link', { name: PEARL }).click()
  await expect(chip(page)).toHaveText('Enviado no correio do jogo')
  return numberOf('shipped')
}

async function write(page: Page, text: string) {
  await field(page).fill(text)
  await field(page).press('Enter')
}

const bubble = (page: Page, text: string) => log(page).getByText(text, { exact: true })
const problem = (page: Page) => log(page).getByRole('alert')
const retry = (page: Page) => log(page).getByRole('button', { name: 'Tentar de novo' })
const storedTexts = async (like: string): Promise<string[]> =>
  (await db.query('SELECT text FROM messages WHERE text LIKE $1 ORDER BY id', [like])).rows.map(
    (row) => row.text,
  )
/** The seller writes in the order's chat, as appendMessage does: one at a time. */
const writeAsSeller = (number: number, text: string) =>
  db.query(
    `INSERT INTO messages (order_id, author, author_id, text)
     SELECT orders.id, 'seller', sellers.user_id, $2
     FROM orders JOIN sellers ON sellers.id = orders.seller_id WHERE number = $1`,
    [number, text],
  )

test('the buyer reviews the delivered order and sees it on the page of the item', async ({
  page,
}) => {
  const number = await openOrder(page)
  const open = page.getByRole('button', { name: 'Avaliar o item' })
  // Only after the item arrived.
  await expect(open).toHaveCount(0)
  await confirm(page).click()
  await open.click()

  const send = page.getByRole('button', { name: 'Enviar avaliação' })
  const form = page.getByRole('form', { name: /^Avaliar o item/ })
  await expect(form).toContainText(PEARL)
  await expect(page.getByRole('radio', { name: '1 estrela de 5' })).toBeFocused()
  await send.click()
  await expect(form.getByRole('alert')).toHaveText('Escolha de 1 a 5 estrelas.')
  await page.getByText('★').nth(3).click()
  await expect(page.getByRole('radio', { name: '4 estrelas de 5' })).toBeChecked()
  await expect(form.getByRole('alert')).toHaveCount(0)
  await page.getByLabel('Comentário').fill('Chegou <b>certinho</b>.')
  await expectToFit(page)

  // The review arrived but its answer was lost: sending it again does not make a second one.
  await page.route('**/api/orders/*/review', async (route) => {
    await route.fetch()
    await route.abort()
  })
  await send.click()
  await expect(form.getByRole('alert')).toHaveText(
    'Não deu para enviar. Confira a internet e tente de novo.',
  )
  await page.unroute('**/api/orders/*/review')
  await send.click()
  await expect(page.getByText('Obrigado pela avaliação!')).toBeVisible()
  await expectToFit(page)

  await page.getByRole('link', { name: 'Avaliações' }).click()
  const reviews = page.getByRole('region', { name: 'Avaliações' })
  const newest = reviews.getByRole('listitem').first()
  await expect(newest).toContainText('Rafa_OB')
  await expect(newest).toContainText('Chegou <b>certinho</b>.')
  await expect(newest.getByRole('img', { name: '4 de 5 estrelas' })).toBeVisible()
  await expect(page.getByRole('link', { name: /22 avaliações/ })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('@marketplace.test')
  await expectToFit(page)
  // The list starts with 3 and opens whole.
  await expect(reviews.getByRole('listitem')).toHaveCount(3)
  await reviews.getByRole('button', { name: 'Ver mais avaliações' }).click()
  await expect(reviews.getByRole('listitem')).toHaveCount(22)

  // The buyer changes their own: still one, with the new words.
  await page.goto(`/pedido/${number}`)
  await page.getByRole('button', { name: 'Editar avaliação' }).click()
  await page.getByRole('radio', { name: '4 estrelas de 5' }).press('ArrowRight')
  await page.getByLabel('Comentário').fill('Chegou certinho e rápido.')
  await page.getByRole('button', { name: 'Salvar avaliação' }).click()
  await page.getByRole('link', { name: 'Avaliações' }).click()
  await expect(newest).toContainText('Chegou certinho e rápido.')
  await expect(newest.getByRole('img', { name: '5 de 5 estrelas' })).toBeVisible()
  await expect(page.getByRole('link', { name: /22 avaliações/ })).toBeVisible()

  // Out of the demo mode nothing of the demo is a review.
  await page.goto(`http://127.0.0.1:3100${new URL(page.url()).pathname}`)
  await expect(reviews).toContainText('Este item ainda não tem avaliações.')
})

test('what is typed before the page answers can be sent', async ({ page }) => {
  await logIn(page, BUYER)
  await page.route('**/_next/static/**/*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    await route.continue()
  })
  await page.goto(`/pedido/${await numberOf('paid')}`, { waitUntil: 'commit' })
  await field(page).fill('Cheguei cedo')
  await page.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(log(page)).toContainText('Cheguei cedo')
})

test('a message that did not go stays on the screen until it goes or is given up', async ({
  page,
  context,
}) => {
  await openOrder(page)
  await context.setOffline(true)
  await write(page, 'Recebi, obrigado!')
  await expect(bubble(page, 'Recebi, obrigado!')).toBeVisible()
  await expect(problem(page)).toHaveText('Não deu para enviar. Confira a internet e tente de novo.')
  await expect(field(page)).toHaveValue('')
  await expectToFit(page)

  // Still without internet: it fails again and nothing is lost.
  await retry(page).click()
  await expect(problem(page)).toBeVisible()
  await context.setOffline(false)

  // Not even by reloading the page.
  await page.reload()
  await expect(problem(page)).toBeVisible()
  await retry(page).click()
  await expect(problem(page)).toHaveCount(0)
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  await expect(bubble(page, 'Recebi, obrigado!')).toHaveCount(1)
  expect(await storedTexts('Recebi%')).toHaveLength(1)

  await context.setOffline(true)
  await write(page, 'Deixa pra lá')
  await log(page).getByRole('button', { name: 'Descartar' }).click()
  await expect(bubble(page, 'Deixa pra lá')).toHaveCount(0)
  await context.setOffline(false)
  await page.reload()
  await expect(bubble(page, 'Recebi, obrigado!')).toHaveCount(1)
  await expect(bubble(page, 'Deixa pra lá')).toHaveCount(0)
})

test('the message arrived but its answer was lost: trying again does not repeat it', async ({
  page,
}) => {
  await openOrder(page)
  let lose = true
  await page.route('**/api/orders/*/messages*', async (route) => {
    if (!lose) return route.continue()
    if (route.request().method() === 'POST') await route.fetch()
    await route.abort()
  })
  await write(page, 'Chegou?')
  await expect(problem(page)).toBeVisible()
  expect(await storedTexts('Chegou?')).toHaveLength(1)
  lose = false
  await retry(page).click()
  await expect(problem(page)).toHaveCount(0)
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  await expect(bubble(page, 'Chegou?')).toHaveCount(1)
  expect(await storedTexts('Chegou?')).toHaveLength(1)
})

test('a poll that brings the message before its own answer does not show it twice', async ({
  page,
}) => {
  await openOrder(page)
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/api/orders/*/messages', async (route) => {
    const response = await route.fetch()
    await held
    await route.fulfill({ response })
  })
  await write(page, 'Vou ver agora')
  await expect(log(page)).toContainText('Você · Enviando…')
  // The poll has it: no longer on its way.
  await expect(log(page)).not.toContainText('Enviando…', { timeout: 10_000 })
  await expect(bubble(page, 'Vou ver agora')).toHaveCount(1)
  answer()
  await page.waitForTimeout(500)
  await expect(bubble(page, 'Vou ver agora')).toHaveCount(1)
})

test('messages written one after the other arrive in that order, even on a slow line', async ({
  page,
}) => {
  await openOrder(page)
  let first = true
  await page.route('**/api/orders/*/messages', async (route) => {
    if (first) {
      first = false
      await new Promise((resolve) => setTimeout(resolve, 1_000))
    }
    await route.continue()
  })
  for (const text of ['seq 1', 'seq 2', 'seq 3']) await write(page, text)
  await expect(log(page).locator('.pd-bub').filter({ hasText: 'seq' })).toHaveText([
    'seq 1',
    'seq 2',
    'seq 3',
  ])
  await expect.poll(() => storedTexts('seq %')).toEqual(['seq 1', 'seq 2', 'seq 3'])
})

test('a new message pulls down only who is at the end of the chat', async ({ page }) => {
  const number = await numberOf('shipped')
  for (let line = 1; line <= 20; line += 1) await writeAsSeller(number, `linha ${line}`)
  await openOrder(page)
  const distance = () =>
    log(page).evaluate((box) => box.scrollHeight - box.scrollTop - box.clientHeight)
  const top = () => log(page).evaluate((box) => box.scrollTop)
  expect(await distance()).toBeLessThan(2)

  await log(page).evaluate((box) => (box.scrollTop = 120))
  await writeAsSeller(number, 'chegou enquanto lia')
  await expect(bubble(page, 'chegou enquanto lia')).toBeAttached({ timeout: 10_000 })
  expect(await top()).toBe(120)

  await log(page).evaluate((box) => (box.scrollTop = box.scrollHeight))
  await writeAsSeller(number, 'chegou no fim')
  await expect(bubble(page, 'chegou no fim')).toBeAttached({ timeout: 10_000 })
  expect(await distance()).toBeLessThan(2)

  // Who writes goes to the end, wherever they were.
  await log(page).evaluate((box) => (box.scrollTop = 0))
  await write(page, 'minha')
  await expect(bubble(page, 'minha')).toBeVisible()
  expect(await distance()).toBeLessThan(2)
})

test('with the keyboard open, the field and the last message are above it', async ({ page }) => {
  await openOrder(page)
  const size = page.viewportSize()!
  // The worst place: the field at the bottom edge of the screen.
  await field(page).evaluate((input) => input.scrollIntoView({ block: 'end' }))
  await field(page).focus()
  // What the keyboard does to the part of the page one can see.
  await page.setViewportSize({ width: size.width, height: size.height - 340 })
  await expect(page.getByRole('button', { name: 'Enviar mensagem' })).toBeInViewport({ ratio: 1 })
  await expect(field(page)).toBeInViewport({ ratio: 1 })
  await expect(bubble(page, 'Pronto, já está no correio. Confere aí?')).toBeInViewport({ ratio: 1 })
})

test('the chat asks for news only while the page is visible', async ({ page }) => {
  await openPurchases(page, BUYER)
  await page.getByRole('link', { name: PEARL }).click()
  let questions = 0
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().includes('/messages?after=')) questions += 1
  })
  await expect.poll(() => questions, { timeout: 10_000 }).toBeGreaterThan(0)

  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await setHidden(true)
  questions = 0
  await page.waitForTimeout(6_000)
  expect(questions).toBe(0)

  await setHidden(false)
  await expect.poll(() => questions, { timeout: 2_000 }).toBeGreaterThan(0)
})

test('outside the hours of the store, the chat says when the answer comes', async ({ page }) => {
  // One hour of the day that is not now.
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(),
  )
  const opens = hour < 12 ? 22 : 0
  await setHours(opens, opens + 1)
  await openPurchases(page, BUYER)
  await page.getByRole('link', { name: PEARL }).click()
  await expect(page.getByText(`Respondemos a partir das ${opens}h`)).toBeVisible()
  // The message goes anyway.
  await field(page).fill('Boa noite')
  await field(page).press('Enter')
  await expect(log(page)).toContainText('Boa noite')
})

test('who never bought sees the way to the items', async ({ page }) => {
  await openPurchases(page, OWNER)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Você ainda não comprou nada.')
  await expectToFit(page)
  await page.getByRole('main').getByRole('link', { name: 'Ver itens à venda' }).click()
  await expect(page).toHaveURL('/itens')
})

test('an order is closed to who is not in it', async ({ page }) => {
  const number = await numberOf('paid')
  // A visitor goes to the login and comes back.
  await page.goto(`/pedido/${number}`)
  await expect(page).toHaveURL(`/entrar?voltar=%2Fpedido%2F${number}`)
  await page.goto('/minhas-compras')
  await expect(page).toHaveURL('/entrar?voltar=%2Fminhas-compras')

  await db.query(
    `UPDATE orders SET buyer_id = (SELECT id FROM users WHERE email = 'dona@marketplace.test')
     WHERE number = $1`,
    [number],
  )
  await fillLogin(page, BUYER)
  await expect(page).toHaveURL('/minhas-compras')
  await expect(page.getByText(`Pedido ${number}`)).toHaveCount(0)
  for (const path of [`/pedido/${number}`, '/pedido/999999', '/pedido/abc']) {
    expect((await page.goto(path))?.status(), path).toBe(404)
  }
  expect((await page.request.get(`/api/orders/${number}/messages`)).status()).toBe(403)
})

// Photos (task 4.5).

/** A screenshot of a screen; the stripes make it neither empty nor quick to load. */
const print = (width = 1920, height = 1080) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
         <defs><pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse">
           <rect width="40" height="40" fill="#274b6d"/><circle cx="20" cy="20" r="9" fill="#ff8a3d"/>
         </pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`,
    ),
  )
    .png()
    .toBuffer()

const photos = (page: Page) => log(page).locator('.pd-photo')
const ready = (page: Page) => page.getByText('Foto pronta para enviar')
const sendButton = (page: Page) => page.getByRole('button', { name: 'Enviar mensagem' })
const viewer = (page: Page) => page.getByRole('dialog')
const storedPhotos = async (): Promise<{ id: number; text: string; photo_key: string }[]> =>
  (
    await db.query(
      'SELECT id, text, photo_key FROM messages WHERE photo_key IS NOT NULL ORDER BY id',
    )
  ).rows

/** Chooses a file by the button, as in the gallery of a phone. */
async function choose(page: Page, buffer: Buffer, name = 'print.png', mimeType = 'image/png') {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Anexar foto' }).click()
  await (await chooser).setFiles({ name, mimeType, buffer })
}

/** What Ctrl+V does with a screenshot. Not by the keyboard: that is the clipboard of the computer. */
async function paste(page: Page, buffer: Buffer, text?: string) {
  await page.evaluate(
    ([base64, plain]) => {
      const bytes = Uint8Array.from(atob(base64!), (char) => char.charCodeAt(0))
      const clipboardData = new DataTransfer()
      clipboardData.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
      if (plain) clipboardData.setData('text/plain', plain)
      const target = document.activeElement ?? document.body
      target.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      )
    },
    [buffer.toString('base64'), text],
  )
}

/** Every photo in the conversation has loaded. */
const expectLoaded = (page: Page) =>
  expect
    .poll(() =>
      photos(page)
        .locator('img')
        .evaluateAll((all) =>
          (all as HTMLImageElement[]).every((one) => one.complete && one.naturalWidth > 0),
        ),
    )
    .toBe(true)

test('the buyer sends a photo, and the seller sees it and opens it large', async ({
  page,
  browser,
}) => {
  const number = await openOrder(page)
  await choose(page, await print())
  await expect(ready(page)).toBeVisible()
  await expectToFit(page)
  await expect(sendButton(page)).toBeInViewport({ ratio: 1 })
  await field(page).fill('Olha o correio, não chegou')
  await sendButton(page).click()
  await expect(ready(page)).toHaveCount(0)
  await expect(field(page)).toHaveValue('')
  await expect(photos(page)).toHaveCount(1)
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  await expectToFit(page)
  const [stored] = await storedPhotos()
  expect(stored!.text).toBe('Olha o correio, não chegou')

  const context = await browser.newContext({ baseURL: site, viewport: page.viewportSize() })
  const seller = await context.newPage()
  const loaded: string[] = []
  seller.on('request', (sent) => {
    if (sent.url().includes('/photos/')) loaded.push(new URL(sent.url()).pathname)
  })
  await logIn(seller, SELLER)
  await seller.goto(`/pedido/${number}`)
  await expect(log(seller)).toContainText('Olha o correio, não chegou')
  await expect(photos(seller)).toHaveCount(1)
  await expectLoaded(seller)
  // The large one only when it is opened.
  const address = `/api/orders/${number}/photos/${stored!.id}`
  expect(loaded).toEqual([`${address}/thumb`])

  // By the keyboard.
  const photo = seller.getByRole('button', { name: 'Abrir foto de Rafa_OB' })
  await photo.focus()
  const scrolled = await log(seller).evaluate((box) => box.scrollTop)
  await seller.keyboard.press('Enter')
  await expect(viewer(seller)).toBeVisible()
  await expect(viewer(seller).getByRole('button', { name: 'Fechar' })).toBeFocused()
  const large = viewer(seller).getByRole('img', { name: 'foto de Rafa_OB' })
  await expect.poll(() => large.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1920)
  expect(loaded).toContain(`${address}/full`)
  // Whole, and in its own size to read it.
  await expect(large).toBeInViewport({ ratio: 1 })
  await viewer(seller).getByRole('button', { name: 'Ver a foto no tamanho real' }).press('Enter')
  expect((await large.boundingBox())!.width).toBe(1920)
  await viewer(seller).getByRole('button', { name: 'Ver a foto inteira' }).press('Enter')
  await expect(large).toBeInViewport({ ratio: 1 })
  // A poll comes and goes: it stays open.
  await seller.waitForTimeout(4_500)
  await expect(viewer(seller)).toBeVisible()
  await seller.keyboard.press('Escape')
  await expect(viewer(seller)).toHaveCount(0)
  await expect(photo).toBeFocused()
  expect(await log(seller).evaluate((box) => box.scrollTop)).toBe(scrolled)
  await photo.click()
  await viewer(seller).getByRole('button', { name: 'Fechar' }).click()
  await expect(viewer(seller)).toHaveCount(0)

  // The seller answers with a photo, without a word: the buyer gets it without reloading.
  await choose(seller, await print(1080, 2400))
  await sendButton(seller).click()
  await expect(photos(page)).toHaveCount(2, { timeout: 10_000 })
  await expect(page.getByRole('button', { name: 'Abrir foto de Lumi' })).toBeVisible()
  await expectLoaded(page)
  await context.close()

  // Out of the order nobody opens it, not even by the address of the public images with its key.
  const visitor = await browser.newContext({ baseURL: site })
  const opened = await visitor.request.get(`${address}/full`)
  expect([opened.status(), await opened.text()]).toEqual([401, ''])
  for (const id of [stored!.photo_key, stored!.photo_key.replace('chat/', '')]) {
    for (const name of [id, encodeURIComponent(`../${id}`)]) {
      expect((await visitor.request.get(`/imagens/${name}/full.webp`)).status(), name).toBe(404)
    }
  }
  await visitor.close()
  const mine = await page.request.get(`${address}/full`)
  expect([mine.status(), mine.headers()['cache-control']]).toEqual([200, 'private, no-cache'])
})

test('a screenshot is pasted, seen before it goes, and can be removed', async ({ page }) => {
  await openOrder(page)
  const image = await print(1000, 600)
  // Without a click in the field.
  await paste(page, image)
  await expect(ready(page)).toBeVisible()
  await page.getByRole('button', { name: 'Remover a foto' }).click()
  await expect(ready(page)).toHaveCount(0)
  await expect(sendButton(page)).toBeDisabled()

  // Text copied with a picture of itself stays text.
  await field(page).focus()
  await paste(page, image, 'Pérola de Força')
  await page.waitForTimeout(300)
  await expect(ready(page)).toHaveCount(0)

  // What cannot go is said at once, and does not take the place of what can.
  const refused = page.getByRole('alert').filter({ hasText: /foto/ })
  await choose(page, Buffer.from('%PDF-1.7'), 'nota.pdf', 'application/pdf')
  await expect(refused).toHaveText(
    'Esse arquivo não dá para enviar. Mande uma foto em JPEG, PNG ou WebP.',
  )
  await choose(page, Buffer.from('<html>'), 'print.png')
  await expect(refused).toHaveText('Essa foto não abriu. Escolha outra.')
  await choose(page, Buffer.alloc(12 * 1024 * 1024 + 1), 'print.png')
  await expect(refused).toHaveText('Essa foto é muito grande. O limite é 12 MB.')
  await expectToFit(page)

  await field(page).focus()
  await paste(page, image)
  await expect(ready(page)).toBeVisible()
  await expect(refused).toHaveCount(0)
  await field(page).press('Enter')
  await expect(photos(page)).toHaveCount(1)
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  expect(await storedPhotos()).toMatchObject([{ text: '' }])
})

test('a photo that did not go stays, even after a reload, and goes once', async ({
  page,
  context,
}) => {
  await openOrder(page)
  await context.setOffline(true)
  await paste(page, await print())
  await field(page).fill('Print do correio')
  await sendButton(page).click()
  await expect(problem(page)).toHaveText('Não deu para enviar. Confira a internet e tente de novo.')
  await expect(photos(page)).toHaveCount(1)
  await expectToFit(page)
  await context.setOffline(false)
  await page.reload()
  await expect(problem(page)).toBeVisible()
  await expect(photos(page).locator('img')).toHaveAttribute('src', /^blob:/)
  await expectLoaded(page)

  // It arrives, but the answer is lost: it is sent again with the same key.
  let lose = true
  await page.route('**/api/orders/*/{messages,photos}*', async (route) => {
    if (!lose) return route.continue()
    if (route.request().method() === 'POST') await route.fetch()
    await route.abort()
  })
  await retry(page).click()
  await expect.poll(async () => (await storedPhotos()).length).toBe(1)
  await expect(problem(page)).toBeVisible()
  lose = false
  await retry(page).click()
  await expect(problem(page)).toHaveCount(0)
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  await expect(photos(page)).toHaveCount(1)
  expect(await storedPhotos()).toMatchObject([{ text: 'Print do correio' }])

  await context.setOffline(true)
  await paste(page, await print())
  await sendButton(page).click()
  await log(page).getByRole('button', { name: 'Descartar' }).click()
  await expect(photos(page)).toHaveCount(1)
  await context.setOffline(false)
  await page.reload()
  await expect(photos(page)).toHaveCount(1)
  await expectLoaded(page)
  await expect(problem(page)).toHaveCount(0)
  expect(await storedPhotos()).toHaveLength(1)
})

test('the conversation does not move when a photo loads', async ({ page }) => {
  const number = await numberOf('shipped')
  await openOrder(page)
  await paste(page, await print())
  await sendButton(page).click()
  await expect(log(page)).toContainText(/Você · \d\d:\d\d/)
  for (let line = 1; line <= 4; line += 1) await writeAsSeller(number, `linha ${line}`)

  let load = () => {}
  const held = new Promise<void>((resolve) => (load = resolve))
  await page.route('**/photos/*/thumb', async (route) => {
    await held
    await route.continue()
  })
  await page.reload()
  await expect(bubble(page, 'linha 4')).toBeInViewport()
  const place = () =>
    log(page).evaluate((box) => [box.scrollHeight, box.scrollHeight - box.scrollTop])
  const before = await place()
  load()
  await photos(page).scrollIntoViewIfNeeded()
  await expectLoaded(page)
  expect((await place())[0]).toBe(before[0])
})

test('a huge body is refused while it arrives, without saying its size', async ({ page }) => {
  const number = await openOrder(page)
  const cookie = (await page.context().cookies()).map((one) => `${one.name}=${one.value}`).join(';')
  const chunk = Buffer.alloc(1024 * 1024)
  /** Sends 200 MB in pieces, until there is an answer; how many MB went by then. */
  const flood = (path: string, headers: Record<string, string>) =>
    new Promise<{ status?: number; sent: number }>((resolve, reject) => {
      let sent = 0
      const upload = request(`${site}/api/orders/${number}/${path}`, {
        method: 'POST',
        headers: { cookie, 'sec-fetch-site': 'same-origin', ...headers },
      })
      upload.on('response', (answer) => {
        resolve({ status: answer.statusCode, sent })
        upload.destroy()
      })
      upload.on('error', reject)
      const write = () => {
        if (upload.destroyed || sent === 200) return
        sent += 1
        upload.write(chunk, () => setTimeout(write, 2))
      }
      write()
    })
  const text = await flood('messages', { 'content-type': 'application/json' })
  expect(text.status).toBe(413)
  expect(text.sent).toBeLessThan(20)
  const photo = await flood('photos', {
    'content-type': 'multipart/form-data; boundary=x',
    'idempotency-key': crypto.randomUUID(),
  })
  expect(photo.status).toBe(413)
  expect(photo.sent).toBeLessThan(60)
})
