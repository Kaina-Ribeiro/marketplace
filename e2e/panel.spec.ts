// The panel of the seller and the owner (task 4.3), by the way a person takes: the login, where it lands, the
// menu, the order. On a computer and, by touch, on an iPhone (WebKit) and an Android phone. These tests change
// orders and stock, so their projects run last, one after the other (playwright.config.ts).
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import pg from 'pg'
import sharp from 'sharp'
import { runOnE2eDatabase } from './seed-database'

test.use({ baseURL: 'http://127.0.0.1:3101' })

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')
const db = new pg.Pool({ connectionString: `${adminBase}/marketplace_e2e`, max: 1 })

const people = {
  buyer: { email: 'comprador@marketplace.test', name: 'Rafa_OB' },
  seller: { email: 'lumi@marketplace.test', name: 'Lumi' },
  owner: { email: 'dona@marketplace.test', name: 'Bel' },
} as const

/** Back to the demo: one order to send (a stone, 10 units), one sent, two delivered and 355 reviewed ones. */
async function reset() {
  await db.query('TRUNCATE orders, last_nicks, rate_limits CASCADE')
  const made = `(SELECT id FROM items WHERE slug LIKE 'lanca-de-teste%')`
  await db.query(`DELETE FROM kit_pieces WHERE piece_id IN ${made}`)
  await db.query(`DELETE FROM items WHERE id IN ${made}`)
  runOnE2eDatabase('pnpm seed')
}
test.beforeEach(reset)
test.afterAll(async () => {
  await reset()
  await db.end()
})

const numberOf = async (status: string): Promise<number> =>
  (await db.query('SELECT number FROM orders WHERE status = $1 ORDER BY number DESC', [status]))
    .rows[0].number

const stockOfStone = async (): Promise<number> =>
  (await db.query(`SELECT stock FROM items WHERE slug = 'pedra-de-fortalecimento-nivel-5'`)).rows[0]
    .stock

const RANKING = `SELECT name FROM items WHERE ranking_position IS NOT NULL ORDER BY ranking_position`

const OFFLINE = 'Não deu para enviar. Confira a internet e tente de novo.'

const header = (page: Page) => page.getByRole('banner')
const pile = (page: Page) => page.locator('.pn-pile')
const toast = (page: Page) => page.locator('.pn-toast.on')
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Mostrar' })
const dialog = (page: Page) => page.getByRole('dialog')
/** The parchment of the chosen item: beside the bag, or the sheet of the phone. */
const parchment = (page: Page) => page.locator('.pn-sheet')
const log = (page: Page) => page.getByRole('log')
/** The menu of this width: in the header, or the bar of the phone. */
const menu = (page: Page) =>
  page.getByRole('navigation', { name: 'Painel', exact: true }).filter({ visible: true })

async function openSiteMenu(page: Page) {
  const button = header(page).getByRole('button', { name: 'Abrir o menu' })
  if (await button.isVisible()) await button.click()
}

/** Logs in from the home, by the menu. */
async function logIn(page: Page, who: keyof typeof people) {
  await page.goto('/')
  await openSiteMenu(page)
  await header(page).getByRole('link', { name: 'Entrar com Discord' }).click()
  await page.getByLabel('E-mail').fill(people[who].email)
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
  await expect(page).toHaveURL(who === 'buyer' ? '/' : '/painel')
}

/** Somebody else, in a browser of their own of the same kind. */
async function openAs(browser: Browser, who: keyof typeof people): Promise<Page> {
  const { viewport, userAgent, hasTouch, isMobile, deviceScaleFactor } = test.info().project.use
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:3101',
    viewport,
    userAgent,
    hasTouch,
    isMobile,
    deviceScaleFactor,
  })
  const page = await context.newPage()
  await logIn(page, who)
  return page
}

/** How far the words of the postmark are from its circle, in pixels of the page. */
const stampRoom = (page: Page) =>
  page
    .locator('.pn-stamp')
    .first()
    .evaluate((stamp) => {
      const { left, top, width } = stamp.getBoundingClientRect()
      const inside = (width * (60 - 3.5)) / 138
      const corners: number[] = []
      const texts = document.createTreeWalker(stamp.querySelector('p')!, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const range = document.createRange()
        range.selectNodeContents(texts.currentNode)
        for (const box of range.getClientRects()) {
          // Half of the line's height: letters don't fill it.
          const y = (box.top + box.bottom) / 2 - top - width / 2
          const high = Math.abs(y) + box.height / 4
          const x = Math.max(width / 2 - (box.left - left), box.right - left - width / 2)
          if (box.width > 1) corners.push(inside - Math.hypot(x, high))
        }
      }
      return Math.min(...corners)
    })

/**
 * At each size of the stamp. Chromium on Linux rounds each letter to a whole pixel, and the words come out about
 * 10% wider than on a phone: the stamp has room for them too.
 */
async function expectStampRoom(page: Page) {
  const size = page.viewportSize()!
  for (const width of [320, 390, 768, 899, 1440]) {
    await page.setViewportSize({ width, height: size.height })
    expect(await stampRoom(page), `${width} px`).toBeGreaterThanOrEqual(4)
  }
  await page.setViewportSize(size)
}

async function expectToFit(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(extra, `${page.url()} scrolls sideways`).toBeLessThanOrEqual(0)
}

test('the seller lands on the panel and sends an order, and the buyer sees it', async ({
  page,
  browser,
}) => {
  await logIn(page, 'seller')
  await expect(page).toHaveTitle('Pedidos | Painel do Baú Estelar')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pedidos')
  await expect(menu(page).getByRole('link', { name: /Pedidos/ })).toHaveText(/1 para enviar/)
  // Every entry leads somewhere, and there is none of a screen that does not exist yet.
  await expect(menu(page).getByRole('link')).toHaveText([/Pedidos/, 'Itens'])
  await expectToFit(page)

  const letter = pile(page).getByRole('article')
  await expect(letter).toContainText('Rafa_OB')
  await expect(letter).toContainText('(10 unidades)')
  await expect(letter.getByText(/^Enviar até/)).toBeVisible()
  await expectStampRoom(page)

  // The question, whole on the screen, and not answered by the same click.
  const mark = letter.getByRole('button', { name: 'Marcar como enviado no correio do jogo' })
  await mark.click()
  const question = letter.getByText('Você já mandou 10 unidades para Rafa_OB?')
  await expect(question).toBeFocused()
  const no = letter.getByRole('button', { name: 'Ainda não' })
  for (const part of [question, letter.getByRole('button', { name: 'Sim, já mandei' }), no]) {
    await expect(part).toBeInViewport({ ratio: 1 })
    const covered = await part.evaluate((element) => {
      const box = element.getBoundingClientRect()
      return !element.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 4))
    })
    expect(covered).toBe(false)
  }
  await no.click()
  await expect(mark).toBeFocused()

  await mark.click()
  await letter.getByRole('button', { name: 'Sim, já mandei' }).click()
  await expect(letter).toContainText('Enviado às')
  await expect(toast(page)).toHaveText(/Pedido \d+ enviado para Rafa_OB\./)
  await expect(pile(page)).toContainText('Nada para enviar agora.')
  await expect(menu(page).getByRole('link', { name: /Pedidos/ })).not.toContainText('para enviar')

  await tabs(page)
    .getByRole('link', { name: /Enviados/ })
    .click()
  await expect(page).toHaveURL('/painel?ver=enviados')
  await expect(page.getByText(/Depois de 3 dias o pedido vira entregue sozinho/)).toBeVisible()
  await expect(page.locator('.pn-list li')).toHaveCount(2)
  await page.getByRole('link', { name: /Pedra de fortalecimento/ }).click()
  await expect(page).toHaveURL(/\/painel\/pedido\/\d+$/)
  await expect(log(page)).toContainText('Enviado no correio do jogo')
  await expect(page.getByText('Só a dona vê')).toHaveCount(0)
  await expect(page.getByText(people.buyer.email)).toHaveCount(0)
  await expectToFit(page)
  const number = page.url().match(/\d+$/)![0]

  const buyer = await openAs(browser, 'buyer')
  await buyer.goto(`/pedido/${number}`)
  await expect(buyer.locator('.pd-head .pd-chip')).toHaveText('Enviado no correio do jogo')
  await expect(log(buyer)).toContainText('Enviado no correio do jogo')
})

test('the chat is the same one for both sides, and the list says there is a new message', async ({
  page,
  browser,
}) => {
  const number = await numberOf('paid')
  const buyer = await openAs(browser, 'buyer')
  await buyer.goto(`/pedido/${number}`)
  await buyer.getByLabel('Mensagem para o vendedor').fill('Já posso abrir o correio?')
  await buyer.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(log(buyer)).toContainText(/Você · \d\d:\d\d/)

  await logIn(page, 'seller')
  await expect(pile(page)).toContainText('Rafa_OB escreveu: Já posso abrir o correio?')
  const all = tabs(page).getByRole('link', { name: 'Todos' })
  await all.click()
  const row = page.locator(`.pn-list a[href='/painel/pedido/${number}']`)
  await expect(row).toContainText('Mensagem nova')
  await row.click()
  await page.getByLabel('Mensagem para o comprador').fill('Vou mandar agora.')
  await page.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(log(buyer)).toContainText('Vou mandar agora.')

  // Read: the way back shows it, without a reload.
  await page.getByRole('link', { name: 'Pedidos', exact: true }).first().click()
  await all.click()
  await expect(row).toBeVisible()
  await expect(page.getByText('Mensagem nova')).toHaveCount(0)

  // For the owner, what the seller wrote is on the side of the store, with the seller's name.
  const owner = await openAs(browser, 'owner')
  await owner.goto(`/painel/pedido/${number}`)
  await expect(log(owner).locator('.is-me').last()).toContainText(
    /Vou mandar agora\..*Lumi · \d\d:\d\d/,
  )
  await expect(log(owner).locator('.is-them').last()).toContainText('Já posso abrir o correio?')
})

test('the owner corrects a nick, confirms a delivery and gives a Pix back', async ({ page }) => {
  await logIn(page, 'owner')
  const paid = await numberOf('paid')
  const before = await stockOfStone()
  await page.goto(`/painel/pedido/${paid}`)
  const own = page.getByRole('region', { name: 'Só a dona vê' })
  await expect(own).toContainText(people.buyer.email)
  await expect(own).toContainText('R$ 25,00')

  await own.getByRole('button', { name: 'Corrigir o nick' }).click()
  const [nick, again] = [
    dialog(page).getByLabel('Nick no Orbelia'),
    dialog(page).getByLabel('Digite o nick de novo'),
  ]
  await expect(nick).toBeFocused()
  await nick.fill('Rafa_D2')
  await dialog(page).getByRole('button', { name: 'Salvar o nick' }).click()
  await expect(again).toBeFocused()
  await expect(dialog(page).getByRole('alert')).toHaveText(
    'Digite o nick de novo, igual ao de cima.',
  )
  await again.fill('Rafa_D2')
  await expect(dialog(page)).toContainText('Os dois nicks estão iguais.')
  await again.press('Enter')
  await expect(toast(page)).toHaveText(`Nick do pedido ${paid} salvo.`)
  await expect(page.getByRole('article').locator('.pn-nick')).toContainText('Rafa_D2')
  await expect(log(page)).toContainText('Nick corrigido de Rafa_OB para Rafa_D2')

  // Cancelled only after she says the Pix went back; the 10 units return to the stock.
  const cancel = own.getByRole('button', { name: 'Cancelar e devolver o Pix' })
  // By the keyboard: Safari gives no focus to a button that was touched, so there is none to give back.
  await cancel.press('Enter')
  const yes = dialog(page).getByRole('button', { name: 'Cancelar o pedido' })
  await expect(yes).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(cancel).toBeFocused()
  await cancel.click()
  await dialog(page).getByText('Já devolvi R$ 25,00 pelo Mercado Pago').click()
  await yes.click()
  await expect(toast(page)).toHaveText(`Pedido ${paid} cancelado.`)
  await expect(page.getByRole('article')).toContainText('cancelado')
  await expect(cancel).toHaveCount(0)
  expect(await stockOfStone()).toBe(before + 10)

  const shipped = await numberOf('shipped')
  await page.goto(`/painel/pedido/${shipped}`)
  await own.getByRole('button', { name: 'Marcar como entregue' }).click()
  await expect(dialog(page).getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await dialog(page).getByRole('button', { name: 'Marcar como entregue' }).click()
  await expect(toast(page)).toHaveText(`Pedido ${shipped} entregue.`)
  await expect(log(page)).toContainText('Entregue')
})

test('a Pix of an item that was gone is on top of the list of the owner, and only there', async ({
  page,
  browser,
}) => {
  const number = await numberOf('paid')
  await db.query(`UPDATE orders SET status = 'paid_out_of_stock' WHERE number = $1`, [number])
  await logIn(page, 'owner')
  const card = page.getByRole('region', { name: `Pix para devolver, pedido ${number}` })
  await expect(card).toContainText('Devolva R$ 25,00 para Rafa_OB')
  await expect(pile(page)).toContainText('Nada para enviar agora.')

  const seller = await openAs(browser, 'seller')
  await expect(pile(seller)).toContainText('Nada para enviar agora.')
  await expect(seller.getByRole('region', { name: 'Pix para devolver' })).toHaveCount(0)
  expect((await seller.goto(`/painel/pedido/${number}`))!.status()).toBe(404)

  await card.getByRole('link', { name: `Ver o pedido ${number}` }).click()
  await expect(page.getByRole('article')).toContainText('Não enviar. Comprado por')
  await expectStampRoom(page)
  await page.getByRole('article').getByRole('button', { name: 'Cancelar e devolver o Pix' }).click()
  await dialog(page)
    .getByText(/Já devolvi/)
    .click()
  await dialog(page).getByRole('button', { name: 'Cancelar o pedido' }).click()
  await expect(toast(page)).toHaveText(`Pedido ${number} cancelado.`)
  await page.goto('/painel')
  await expect(card).toHaveCount(0)
})

test('the owner hides a review from the store and shows it again', async ({ page }) => {
  const { rows } = await db.query(
    `SELECT o.number, i.slug, r.comment FROM reviews r
     JOIN orders o ON o.id = r.order_id JOIN items i ON i.id = r.item_id
     WHERE r.comment IS NOT NULL ORDER BY r.created_at DESC LIMIT 1`,
  )
  const { number, slug, comment } = rows[0]
  await logIn(page, 'owner')
  await page.goto(`/painel/pedido/${number}`)
  const own = page.getByRole('region', { name: 'Só a dona vê' })
  await expect(own).toContainText(comment)
  await expectStampRoom(page) // the date of a sent order
  await expect(own).toContainText('Aparece na página do item.')
  await own.getByRole('button', { name: 'Esconder da loja' }).click()
  await expect(own).toContainText('Escondida. Só o comprador vê.')
  await page.goto(`/item/${slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(comment)).toHaveCount(0)
  await page.goto(`/painel/pedido/${number}`)
  await own.getByRole('button', { name: 'Mostrar na loja' }).click()
  await expect(own).toContainText('Aparece na página do item.')
})

test('what the owner changes in "Loja" is what the site shows', async ({ page, browser }) => {
  await logIn(page, 'owner')
  await menu(page).getByRole('link', { name: 'Loja' }).click()
  const pages = page.getByRole('navigation', { name: 'Loja', exact: true })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dados da loja')

  // The delivery time, by the number inside its sentence.
  const minutes = page.getByLabel('Enviar em até, em minutos')
  const save = page.getByRole('button', { name: 'Salvar dados da loja' })
  await minutes.fill('0')
  await save.click()
  await expect(minutes).toBeFocused()
  await expect(minutes).toHaveAccessibleDescription('Escreva os minutos, de 1 a 1.440.')
  await minutes.fill('45')
  await expect(page.getByText('Escreva os minutos')).toHaveCount(0)
  await save.click()
  await expect(toast(page)).toHaveText('Dados da loja salvos.')
  // Beside the button, never on it.
  const [said, button] = [(await toast(page).boundingBox())!, (await save.boundingBox())!]
  expect(said.y + said.height <= button.y || said.y >= button.y + button.height).toBe(true)
  await expectToFit(page)

  await pages.getByRole('link', { name: 'Textos' }).click()
  await page.getByRole('button', { name: 'Reembolso' }).click()
  const publish = page.getByRole('button', { name: /^Publicar a versão \d+$/ })
  await expect(publish).toBeDisabled()
  const text = page.getByRole('textbox', { name: 'Texto' })
  // Another text each time: one equal to what is on the site is not published again.
  const before = `## Prazo\n${Date.now()}: devolvemos em`
  await text.fill(`${before} um dia.`)
  await text.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(field.value.length - 7, field.value.length - 1),
  )
  await page.getByRole('button', { name: 'Negrito' }).click()
  await expect(text).toHaveValue(`${before} **um dia**.`)
  await expect(text).toBeFocused()
  await expect(page.locator('.pn-doc strong')).toHaveText('um dia')
  // What was typed waits while she looks at another text.
  await page.getByRole('button', { name: 'Termos' }).click()
  await expect(publish).toBeDisabled()
  await page.getByRole('button', { name: 'Reembolso' }).click()
  await publish.click()
  await expect(toast(page)).toHaveText(/^Política de reembolso: versão\s\d+ publicada\.$/)
  await expect(publish).toBeDisabled()
  await expectToFit(page)

  await pages.getByRole('link', { name: 'Mais vendidos' }).click()
  const names = page.locator('.pn-rank .pn-who strong')
  await expect(names).toHaveCount(8)
  const [first, second, third] = await names.allTextContents()
  // Two steps down, one right after the other: both are kept.
  const down = page.getByRole('button', { name: `Descer ${first}` })
  await down.click()
  await down.click()
  await expect(names.nth(2)).toHaveText(first!)
  await page.getByRole('button', { name: `Tirar ${second} da lista` }).click()
  await expect(names).toHaveCount(7)
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(names.first()).toHaveText(second!)
  await expect(page.getByRole('button', { name: `Tirar ${second} da lista` })).toBeFocused()
  await expectToFit(page)
  await expect
    .poll(async () => (await db.query(RANKING)).rows.slice(0, 3).map(({ name }) => name))
    .toEqual([second, third, first])
  // Without a connection the list goes back, and the message says so in place of "saiu da lista".
  await page.context().setOffline(true)
  await page.getByRole('button', { name: `Tirar ${third} da lista` }).click()
  await expect(toast(page)).toHaveText(OFFLINE)
  await expect(toast(page)).toBeInViewport({ ratio: 1 })
  await expect(names).toHaveCount(8)
  await page.context().setOffline(false)

  await page.goto('/item/pedra-de-fortalecimento-nivel-5')
  await expect(page.getByText(/^Entrega em até 45 minutos, das 9h às 23h\./)).toBeVisible()
  await page.goto('/reembolso')
  await expect(page.getByRole('heading', { name: 'Prazo' })).toBeVisible()
  await expect(page.locator('.lg-doc strong')).toHaveText('um dia')
  await page.goto('/')
  await expect(page.locator('#mais h3').first()).toHaveText(second!)

  // Only hers: the seller has no entry to it, and the address does not exist for anybody else.
  const seller = await openAs(browser, 'seller')
  await expect(menu(seller).getByRole('link', { name: 'Loja' })).toHaveCount(0)
  const buyer = await openAs(browser, 'buyer')
  for (const other of [seller, buyer])
    for (const path of ['', '/textos', '/mais-vendidos', '/pessoas']) {
      expect((await other.goto(`/painel/loja${path}`))!.status(), path).toBe(404)
      await expect(other).toHaveTitle('Baú Estelar')
    }
})

test('the owner gives a role, takes it back and deactivates an account', async ({
  page,
  browser,
}) => {
  const { email, name } = people.buyer
  await db.query(`UPDATE users SET role = 'buyer', deactivated_at = NULL WHERE email = $1`, [email])
  const buyer = await openAs(browser, 'buyer')
  await logIn(page, 'owner')
  await page.goto('/painel/loja/pessoas')
  const team = page.locator('.pn-team li')
  await expect(team).toHaveCount(2)
  await expect(team.filter({ hasText: 'Bel (você)' }).getByRole('button')).toHaveCount(0)
  const search = page.getByRole('searchbox', { name: 'Buscar pessoa' })
  await search.fill('ninguem')
  await expect(page.getByText(/^Ninguém com esse nome/)).toBeVisible()
  await search.fill('comprador@')
  await expect(page).toHaveURL('/painel/loja/pessoas?busca=comprador%40')
  const role = page.getByLabel(`Papel de ${name}`)
  await role.selectOption('Vendedora')
  await expect(toast(page)).toContainText(`${name} agora é Vendedora.`)
  await expect(team).toHaveCount(1)
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(team).toHaveCount(0)
  await expect(role).toBeFocused()
  await expect(role).toHaveValue('buyer')
  // A role that could not be taken back is said where she looks, not at the top of the list.
  await role.selectOption('Vendedora')
  await expect(team).toHaveCount(1)
  await page.context().setOffline(true)
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(toast(page)).toHaveText(OFFLINE)
  await expect(toast(page)).toBeInViewport({ ratio: 1 })
  await page.context().setOffline(false)
  await role.selectOption('Comprador')
  await expect(team).toHaveCount(0)
  await expect(role).toHaveValue('buyer')

  const off = page.getByRole('button', { name: `Desativar a conta de ${name}` })
  // The focus is on the button that does nothing: an Enter too many deactivates nobody.
  await off.press('Enter')
  await expect(dialog(page).getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(off).toBeFocused()
  await off.click()
  await dialog(page).getByRole('button', { name: 'Desativar a conta' }).click()
  await expect(toast(page)).toHaveText(`Conta de ${name} desativada.`)
  await expect(page.getByText('Conta desativada', { exact: true })).toBeVisible()
  await expectToFit(page)
  // Out of the store at once.
  await buyer.goto('/minhas-compras')
  await expect(buyer).toHaveURL(/\/entrar/)
  await page.getByRole('button', { name: `Reativar a conta de ${name}` }).click()
  await expect(toast(page)).toHaveText(`Conta de ${name} reativada.`)
  await expect(off).toBeVisible()
})

test('every order is found by the nick or the number, and the list grows in place', async ({
  page,
}) => {
  await logIn(page, 'seller')
  await tabs(page).getByRole('link', { name: 'Todos' }).click()
  const rows = page.locator('.pn-list a')
  await expect(rows).toHaveCount(50)
  await page.getByRole('link', { name: 'Mostrar mais pedidos' }).click()
  await expect(rows).toHaveCount(100)
  await expect(rows.nth(50)).toBeFocused()

  const search = page.getByRole('searchbox', { name: 'Buscar pedido' })
  const number = await numberOf('paid')
  await search.fill(String(number))
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Rafa_OB')
  await expect(page).toHaveURL(`/painel?ver=todos&busca=${number}`)
  await search.fill('nick que nao existe')
  await expect(page.getByText('Nenhum pedido com esse nick ou número.')).toBeVisible()
  await search.fill('')
  await expect(rows).toHaveCount(50)
})

test('the seller changes an item in the bag, takes it back, and the shop shows what stayed', async ({
  page,
}) => {
  await logIn(page, 'seller')
  await menu(page).getByRole('link', { name: 'Itens' }).click()
  await expect(page).toHaveURL('/painel/itens')
  await expect(page).toHaveTitle('Itens | Painel do Baú Estelar')
  const cell = page.getByRole('toolbar', { name: 'Itens' }).getByRole('button')
  const findStone = async () => {
    await page.getByRole('searchbox', { name: 'Buscar item' }).fill('nivel 5 fortalecimento')
    await expect(cell).toHaveCount(1)
  }
  await findStone()
  await cell.click()
  await expect(parchment(page)).toBeVisible()
  await expectToFit(page)

  const price = parchment(page).getByLabel(/^Preço de /)
  const stock = parchment(page).getByLabel(/^Estoque de /)
  const undo = toast(page).getByRole('button', { name: 'Desfazer' })
  await price.fill('3,75')
  await price.press('Enter')
  await expect(toast(page)).toContainText(/reço de R\$\s2,50 para R\$\s3,75\./)
  await undo.click()
  await expect(price).toHaveValue('2,50')
  await price.fill('3,75')
  await price.press('Enter')
  await expect(toast(page)).toContainText(/para R\$\s3,75\./)

  // Clicks in a row are one change, and one "Desfazer".
  const more = parchment(page).getByRole('button', { name: /^Pôr mais 1/ })
  for (const now of ['101', '102', '103']) {
    await more.click()
    await expect(stock).toHaveValue(now)
  }
  await expect(toast(page)).toContainText('stoque de 100 para 103.')
  await undo.click()
  await expect(stock).toHaveValue('100')
  await expect.poll(stockOfStone).toBe(100)
  await stock.fill('2')
  await stock.press('Enter')
  await expect(toast(page)).toContainText('stoque de 100 para 2.')

  await parchment(page).getByRole('link', { name: 'Ver na loja' }).click()
  await expect(page).toHaveURL('/item/pedra-de-fortalecimento-nivel-5')
  await expect(page.getByRole('main')).toContainText('3,75')
  await expect(page.getByRole('main')).toContainText('Restam 2')

  await page.goto('/painel/itens')
  await findStone()
  await cell.click()
  await parchment(page).getByRole('switch').click()
  await expect(toast(page)).toContainText(/aiu da loja\./)
  await expect(parchment(page)).toContainText('Não aparece na loja.')
  expect((await page.goto('/item/pedra-de-fortalecimento-nivel-5'))!.status()).toBe(404)
})

test('the owner puts an item with a photo in the shop, hides it, and changes a kit', async ({
  page,
}) => {
  await logIn(page, 'owner')
  await menu(page).getByRole('link', { name: 'Itens' }).click()
  await page.getByRole('link', { name: 'Novo item' }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Novo item')
  const save = page.getByRole('button', { name: 'Salvar item' })
  const name = page.getByLabel('Nome do item')
  await save.click()
  await expect(page.getByText('Escreva o nome do item.')).toBeVisible()
  await expect(name).toBeFocused()

  const photo = await sharp({ create: { width: 90, height: 90, channels: 3, background: '#a30' } })
    .png()
    .toBuffer()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'lanca.png', mimeType: 'image/png', buffer: photo })
  const card = page.locator('.pn-mine')
  await expect(card.locator('img')).toHaveAttribute('src', /^\/imagens\//)
  await name.fill('Lança de Teste')
  await page.getByRole('radio', { name: 'Épico' }).check()
  await page.getByLabel('Categoria').selectOption({ label: 'Armas' })
  await page.getByLabel('Preço', { exact: true }).fill('1.234,50')
  await page.getByLabel('Estoque', { exact: true }).fill('4')
  await page.getByLabel('Valor do atributo 1').fill('Arma')
  await expect(card).toContainText('Lança de Teste')
  await expect(card).toContainText('1.234')
  // The longest pack still leaves the quality alone, at the top of the card.
  await page.getByLabel('Vendido por').fill('pacote com 100 pedras de fortalecimento')
  const [quality, pack] = await Promise.all(
    ['.vr-q', '.vr-tag'].map((badge) => card.locator(badge).boundingBox()),
  )
  expect(quality!.x + quality!.width).toBeLessThan(pack!.x)
  await page.getByLabel('Vendido por').fill('')
  await expect(page.locator('.co-err')).toHaveCount(0)
  await expectToFit(page)
  await save.click()
  await expect(toast(page)).toHaveText('Item salvo.')
  await expect(page).toHaveURL(/\/painel\/itens\/\d+$/)
  const form = page.url()
  await page.goto('/item/lanca-de-teste')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lança de Teste')
  await expect(page.getByRole('main')).toContainText('1.234')

  await page.goto(form)
  await page.getByRole('switch', { name: 'Na loja' }).click()
  await save.click()
  await expect(toast(page)).toHaveText('Item salvo.')
  expect((await page.goto('/item/lanca-de-teste'))!.status()).toBe(404)

  // The kit: another weapon, from the question that "Trocar" opens, and its price.
  await page.goto('/painel/itens')
  await page.getByRole('button', { name: /Kit Ronin/ }).click()
  await parchment(page).getByRole('link', { name: 'Editar o kit' }).click()
  await page.getByRole('button', { name: 'Trocar: Arma' }).click()
  // The field stays where it is, however many items the search leaves.
  const find = dialog(page).getByRole('searchbox', { name: 'Buscar item' })
  await find.focus()
  const place = await find.boundingBox()
  await find.fill('nada com este nome')
  await expect(dialog(page)).toContainText('Nenhum item com esse nome.')
  expect(await find.boundingBox()).toEqual(place)
  await find.fill('lanca')
  expect(await find.boundingBox()).toEqual(place)
  await dialog(page)
    .getByRole('button', { name: /Lança de Teste/ })
    .click()
  await expect(dialog(page)).toHaveCount(0)
  const saving = page.getByText(/O comprador economiza/)
  await page.getByLabel('No kit').fill('1.294,50')
  await expect(saving).toHaveCount(0)
  await page.getByLabel('No kit').fill('1.000,00')
  await expect(saving).toHaveText(/R\$\s294,50/)
  await page.getByRole('button', { name: 'Salvar kit' }).click()
  await expect(toast(page)).toHaveText('Kit salvo.')
  await page.goto('/kit/kit-ronin-feminino-completo')
  await expect(page.getByRole('main')).toContainText('1.000')
  await expect(page.getByRole('main')).toContainText('Lança de Teste')
})

test('the way between the store and the panel, for each one', async ({ page, browser }) => {
  // A visitor logs in and comes back to the address they asked for.
  await page.goto('/painel?ver=enviados')
  await expect(page).toHaveURL(/\/entrar\?/)
  await page.getByLabel('E-mail').fill(people.seller.email)
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
  await expect(page).toHaveURL('/painel?ver=enviados')

  await page.goto('/')
  await openSiteMenu(page)
  await expect(header(page).getByRole('link', { name: 'Minhas compras' })).toHaveCount(0)
  await header(page)
    .getByRole('link', { name: /^Painel/ })
    .filter({ visible: true })
    .click()
  await expect(page).toHaveURL('/painel')
  await header(page)
    .getByRole('button', { name: /^Lumi ?, sua conta$/ })
    .click()
  const toStore = header(page).getByRole('link', { name: 'Ver a loja' }).filter({ visible: true })
  await toStore.first().click()
  await expect(page).toHaveURL('/')

  // The owner also buys, so she has both.
  const owner = await openAs(browser, 'owner')
  await owner.goto('/')
  await openSiteMenu(owner)
  await expect(
    header(owner).getByRole('link', { name: 'Minhas compras' }).filter({ visible: true }),
  ).toBeVisible()
  const account = header(owner).getByRole('button', { name: /^Bel ?, sua conta$/ })
  if (await account.isVisible()) await account.click()
  await header(owner)
    .getByRole('link', { name: /^Painel/ })
    .filter({ visible: true })
    .click()
  await expect(owner).toHaveURL('/painel')

  // For a buyer it does not exist.
  const buyer = await openAs(browser, 'buyer')
  await openSiteMenu(buyer)
  await expect(header(buyer).getByRole('link', { name: /^Painel/ })).toHaveCount(0)
  for (const path of ['/painel', '/painel/itens', `/painel/pedido/${await numberOf('paid')}`]) {
    expect((await buyer.goto(path))!.status(), path).toBe(404)
    await expect(buyer.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada')
    await expect(buyer).toHaveTitle('Baú Estelar')
  }
})

test('with the keyboard of the phone open, the bar is gone and the field is in sight', async ({
  page,
}) => {
  test.skip(!test.info().project.use.isMobile, 'only a phone has one')
  // No engine opens a real one: the part of the screen that is left says it is open.
  await page.addInitScript(() => {
    const screen = window.visualViewport!
    const own = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!
    let keyboard = 0
    Object.defineProperty(screen, 'height', {
      get: () => (own.get!.call(screen) as number) - keyboard,
    })
    Object.assign(window, {
      openKeyboard: (height: number) => {
        keyboard = height
        screen.dispatchEvent(new Event('resize'))
      },
    })
  })
  const KEYBOARD = 300
  const keyboard = (height: number) =>
    page.evaluate(
      (tall) => (window as unknown as { openKeyboard: (tall: number) => void }).openKeyboard(tall),
      height,
    )
  await logIn(page, 'owner')
  await page.goto(`/painel/pedido/${await numberOf('paid')}`)
  const bar = page.locator('.pn-bar')
  await expect(bar).toBeVisible()
  await page.getByRole('button', { name: 'Corrigir o nick' }).tap()
  await keyboard(KEYBOARD)
  await expect(bar).toBeHidden()
  const left = await page.evaluate(() => innerHeight)
  for (const label of ['Nick no Orbelia', 'Digite o nick de novo']) {
    const field = dialog(page).getByLabel(label)
    await field.tap()
    const box = (await field.boundingBox())!
    expect(box.y, label).toBeGreaterThan(0)
    expect(box.y + box.height, label).toBeLessThanOrEqual(left - KEYBOARD)
  }
  // The buttons are reached by scrolling inside the question.
  const save = dialog(page).getByRole('button', { name: 'Salvar o nick' })
  await save.scrollIntoViewIfNeeded()
  const box = (await save.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(left - KEYBOARD)
  await keyboard(0)
  await page.keyboard.press('Escape')
  await expect(bar).toBeVisible()

  const expectBigText = async () => {
    const small = await page
      .locator(':is(input:not([type=radio]), textarea, select):visible')
      .evaluateAll((fields) =>
        fields
          .filter((field) => parseFloat(getComputedStyle(field).fontSize) < 16)
          .map((field) => field.outerHTML),
      )
    expect(small, 'the iPhone zooms into a field with smaller text').toEqual([])
  }
  await expectBigText()

  // The sheet of an item comes up with the keyboard, and the bar of a form gives it its place.
  const expectInSight = async (field: Locator, whileTyping = async () => {}) => {
    await field.tap()
    await keyboard(KEYBOARD)
    await expect(bar).toBeHidden()
    await expect
      .poll(async () => {
        const box = (await field.boundingBox())!
        return box.y > 0 && box.y + box.height <= left - KEYBOARD
      })
      .toBe(true)
    await whileTyping()
    await expectBigText()
    await keyboard(0)
    await expect(bar).toBeVisible()
  }
  await page.goto('/painel/itens')
  await page.getByRole('button', { name: /Cristais/ }).tap()
  await expectInSight(parchment(page).getByLabel(/^Preço de /))
  await parchment(page).getByRole('button', { name: 'Fechar' }).tap()
  await page.getByRole('link', { name: 'Novo item' }).first().tap()
  await expectInSight(page.getByLabel('Vendido por'))

  // In "Loja", the button that saves goes back to its place in the page.
  await page.goto('/painel/loja')
  await expect(page.locator('.pn-dock')).toHaveCSS('position', 'sticky')
  await expectInSight(page.getByLabel('Cidade'), () =>
    expect(page.locator('.pn-dock')).toHaveCSS('position', 'static'),
  )
})
