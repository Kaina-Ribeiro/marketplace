// The legal pages (task 5.2): from the footer, between each other and inside one by the index; and a
// text changed in the database, which is on the page at the next visit, without a new build. Both
// widths run at the same time on one database, so only the desktop changes texts (privacy and refund)
// and the other tests count the sections of the terms, which nobody changes.
import { expect, test, type Page } from '@playwright/test'
import pg from 'pg'

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

const pages = [
  ['Termos de compra', '/termos'],
  ['Política de reembolso', '/reembolso'],
  ['Privacidade', '/privacidade'],
] as const

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900

test('every page opens from the footer and from the tabs, and fits the screen', async ({
  page,
}) => {
  for (const [name, path] of pages) {
    await page.goto('/')
    await page.getByRole('contentinfo').getByRole('link', { name }).click()
    await expect(page).toHaveURL(path)
    await expect(title(page)).toHaveText(name)
    await expect(page).toHaveTitle(`${name} | Baú Estelar`)
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    expect(fits, path).toBe(true)
  }
  const tabs = page.getByRole('navigation', { name: 'Termos e políticas' })
  for (const [name, path] of pages) {
    await tabs.getByRole('link', { name }).click()
    await expect(page).toHaveURL(path)
    await expect(tabs.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
  }
})

test('"Nesta página" goes to the section, gives it the focus and marks it', async ({ page }) => {
  await page.goto('/termos')
  const box = page.locator('details.lg-tocm')
  const index = isPhone(page) ? box : page.getByRole('complementary', { name: 'Nesta página' })
  if (isPhone(page)) {
    await expect(box).toContainText('10 seções')
    await box.locator('summary').click()
  }
  await expect(index.getByRole('link')).toHaveCount(10)
  await expect(index.getByRole('link').first()).toHaveAttribute('aria-current', 'true')

  const heading = page.getByRole('heading', { level: 2, name: 'Ligação com o Orbelia' })
  const link = index.getByRole('link', { name: 'Ligação com o Orbelia' })
  await link.click()
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()
  await expect(page).toHaveURL('/termos#ligacao-com-o-orbelia')
  if (isPhone(page)) await expect(box).not.toHaveAttribute('open')
  else await expect(link).toHaveAttribute('aria-current', 'true')

  // The same section again scrolls back to it, and is not one more step for the back button.
  const steps = await page.evaluate(() => history.length)
  await page.evaluate(() => window.scrollTo(0, 0))
  if (isPhone(page)) await box.locator('summary').click()
  await link.click()
  await expect(heading).toBeInViewport()
  expect(await page.evaluate(() => history.length)).toBe(steps)

  // The address of a section opens the page on it.
  await page.goto('/')
  await page.goto('/termos#reembolso')
  await expect(page.getByRole('heading', { level: 2, name: 'Reembolso' })).toBeInViewport()
})

test('a text changed in the database is on the page without a new build', async ({ page }) => {
  test.skip(isPhone(page), 'The text is the same at every width.')
  const db = new pg.Client({ connectionString: `${adminBase}/marketplace_e2e` })
  await db.connect()
  const { rows } = await db.query('SELECT privacy_text, refund_text FROM settings')
  try {
    await page.goto('/privacidade')
    await expect(page.getByRole('heading', { name: 'Cookies da loja' })).toHaveCount(0)
    await db.query("UPDATE settings SET privacy_text = privacy_text || $1, refund_text = ''", [
      '\n\n## Cookies da loja\n\nSó o do login. <img src=x onerror="window.ranHtml = true">',
    ])
    await page.reload()
    const section = page.getByRole('region', { name: 'Cookies da loja' })
    await expect(section).toContainText('Só o do login. <img src=x')
    await expect(section.locator('img')).toHaveCount(0)
    expect(await page.evaluate(() => 'ranHtml' in window)).toBe(false)
    await expect(
      page.getByRole('complementary', { name: 'Nesta página' }).getByRole('link').last(),
    ).toHaveText('8Cookies da loja')

    await page.goto('/reembolso')
    await expect(page.getByText('Este texto ainda não foi publicado.')).toBeVisible()
  } finally {
    const [{ privacy_text, refund_text }] = rows
    await db.query('UPDATE settings SET privacy_text = $1, refund_text = $2', [
      privacy_text,
      refund_text,
    ])
    await db.end()
  }
})
