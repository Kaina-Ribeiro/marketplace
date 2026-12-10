// The login (task 2.2) at a phone width (375 px) and a desktop width (1440 px): each demo account
// logs in, lands on the page it came from, sees its name in the header and logs out. These tests use
// the second server of playwright.config.ts, which runs with DEMO_MODE=1 and made-up Discord keys;
// Discord itself is never reached.
import { expect, test, type Page } from '@playwright/test'

const demoSite = 'http://127.0.0.1:3101'
/** The password `e2e/seed-database.ts` gives the demo accounts. */
const password = 'marketplace-e2e'

const CATALOG = '/itens?categoria=perolas&ordem=menor-preco'
const PEARL = '/item/perola-de-forca-nivel-4'

const header = (page: Page) => page.getByRole('banner')

/** On a phone the account and the login are behind the three-line button. Says whether it is a phone. */
async function openPhoneMenu(page: Page) {
  const button = header(page).getByRole('button', { name: 'Abrir o menu' })
  const isPhone = await button.isVisible()
  if (isPhone) await button.click()
  return isPhone
}

async function fillDemoLogin(page: Page, email: string, typed = password) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(typed)
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
}

test.describe('in demo mode', () => {
  test.use({ baseURL: demoSite })

  for (const account of [
    { email: 'dona@marketplace.test', name: 'Bel' },
    { email: 'lumi@marketplace.test', name: 'Lumi' },
    { email: 'comprador@marketplace.test', name: 'Rafa_OB' },
  ]) {
    test(`${account.name} logs in from a page, returns to it and logs out`, async ({
      page,
      context,
    }) => {
      await page.goto(CATALOG)
      await openPhoneMenu(page)
      await header(page).getByRole('link', { name: 'Entrar com Discord' }).click()
      await expect(page).toHaveTitle('Entrar | Baú Estelar')

      await fillDemoLogin(page, account.email)
      await expect(page).toHaveURL(CATALOG)

      // The session cookie is out of reach of the page's JavaScript.
      const session = (await context.cookies()).find((cookie) => cookie.name.includes('session'))
      expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' })

      await page.reload()
      // The header of a kept page learns who is logged in after the page arrives (StoreHeader.tsx).
      const isPhone = await openPhoneMenu(page)
      const chip = header(page).getByRole('button', {
        name: new RegExp(`^${account.name} ?, sua conta$`),
      })
      if (isPhone) {
        const menu = header(page).getByRole('navigation', { name: 'Menu', exact: true })
        await expect(menu).toContainText(`${account.name}Conta de teste`)
      } else await chip.click()

      // Who is logged in has nothing to do on the login page.
      const other = await context.newPage()
      await other.goto(`/entrar?voltar=${PEARL}`)
      await expect(other).toHaveURL(PEARL)
      await other.close()

      await header(page).getByRole('button', { name: 'Sair' }).click()
      await expect(chip).toHaveCount(0)
      await expect(page).toHaveURL(CATALOG)
      await openPhoneMenu(page)
      await expect(header(page).getByRole('link', { name: 'Entrar com Discord' })).toBeVisible()

      // The old cookie is worth nothing: the session is gone from the database.
      await context.addCookies([session!])
      await page.goto('/entrar')
      await expect(page).toHaveURL('/entrar')
    })
  }

  test('from an item, the page shows what is being bought', async ({ page }) => {
    await page.goto(`/entrar?voltar=${PEARL}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Entre para continuar a compra',
    )
    await expect(page.locator('.en-glass')).toContainText('Pérola de Força nível 4')
    await expect(page.locator('.en-glass')).toContainText(/R\$\s*18,00/)
  })

  test('a wrong password says so and keeps the way back', async ({ page }) => {
    await page.goto(`/entrar?voltar=${PEARL}`)
    await fillDemoLogin(page, 'comprador@marketplace.test', 'senha-errada')
    await expect(page.locator('main').getByRole('alert')).toHaveText('E-mail ou senha incorretos.')
    await fillDemoLogin(page, 'comprador@marketplace.test')
    await expect(page).toHaveURL(PEARL)
  })

  test('another site in `voltar` leads to the home', async ({ page }) => {
    await page.goto('/entrar?voltar=//evil.example')
    await fillDemoLogin(page, 'comprador@marketplace.test')
    await expect(page).toHaveURL(`${demoSite}/`)
  })

  for (const javaScriptEnabled of [true, false]) {
    test(`"Entrar com Discord" leads to Discord, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ baseURL: demoSite, javaScriptEnabled })
      await context.route('https://discord.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Discord' }),
      )
      const page = await context.newPage()
      await page.goto(`/entrar?voltar=${PEARL}`)
      await page.locator('main').getByRole('button', { name: 'Entrar com Discord' }).click()
      await expect(page).toHaveURL(/^https:\/\/discord\.com\/.*authorize\?/)
      const asked = new URL(page.url()).searchParams
      expect(asked.get('redirect_uri')).toBe(`${demoSite}/api/auth/callback/discord`)
      expect(asked.get('state')).toBeTruthy()
      await context.close()
    })
  }

  test('a callback nobody started opens no session', async ({ page, context }) => {
    await page.goto('/api/auth/callback/discord?code=x&state=made-up')
    await expect(page).toHaveURL(/\/entrar\?/)
    await expect(page.locator('main').getByRole('alert')).toHaveText(
      'Não deu para entrar. Tente de novo.',
    )
    expect((await context.cookies()).filter((cookie) => cookie.name.includes('session'))).toEqual(
      [],
    )
  })
})

test('without demo mode there is no password form', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entre com Discord ou Google')
  await expect(page.locator('input[type="password"], input[type="email"]')).toHaveCount(0)
})

test('the login page fits the screen in both themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme)
    for (const url of ['/entrar', `${demoSite}/entrar?voltar=${PEARL}`]) {
      await page.goto(url)
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
      expect(fits, `${url} ${theme}`).toBe(true)
    }
  }
})
