// Smoke test of the built app booted against an empty database (task 1.1's test): migrations
// apply on boot, the health check answers, and the home is served safely.
import { expect, test } from '@playwright/test'

test('GET /api/health answers ok with the database up', async ({ request }) => {
  const response = await request.get('/api/health')
  expect(response.status()).toBe(200)
  // The routine of the orders started with the server and finished its first run.
  expect(await response.json()).toMatchObject({ ok: true, db: true, routine: 'ok' })
  expect(response.headers()['cache-control']).toContain('no-store')
})

test('an unknown page answers 404 with the not-found page', async ({ page }) => {
  const response = await page.goto('/nao-existe')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeVisible()
  await expect(page.getByText('Esse endereço não existe ou mudou.')).toBeVisible()
  await page.getByRole('link', { name: 'Voltar para a loja' }).click()
  await expect(page).toHaveURL('/')
})

test('the home page is served with security headers and fits the screen', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  const headers = response?.headers() ?? {}
  expect(headers['content-security-policy']).toBeTruthy()
  expect(headers['x-powered-by']).toBeUndefined()
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Itens do Orbelia com entrega no correio do jogo',
    }),
  ).toBeVisible()
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(fits).toBe(true)
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
})
