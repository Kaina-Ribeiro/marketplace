// Opens the panel as the owner, who sees everything it has, for the tests that only look at its screens.
import { expect, type Cookie, type Page } from '@playwright/test'
import pg from 'pg'

const adminBase = (
  process.env.DATABASE_URL_ADMIN ?? 'postgres://marketplace:marketplace@127.0.0.1:5445'
)
  .trim()
  .replace(/\/+$/, '')

/** The login of this worker, used again: the site takes 20 in 5 minutes, from all the tests together. */
let session: Cookie[] = []

/** Logs in on the demo server and lands on `/painel`. */
export async function openPanel(page: Page) {
  const site = 'http://127.0.0.1:3101'
  if (session.length > 0) {
    await page.context().addCookies(session)
    await page.goto(`${site}/painel`)
  } else {
    const db = new pg.Client({ connectionString: `${adminBase}/marketplace_e2e` })
    await db.connect()
    await db.query('DELETE FROM rate_limits')
    await db.end()
    await page.goto(`${site}/entrar`)
    await page.getByLabel('E-mail').fill('dona@marketplace.test')
    await page.getByLabel('Senha').fill('marketplace-e2e')
    await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
  }
  await expect(page).toHaveURL(`${site}/painel`)
  session = await page.context().cookies()
}
