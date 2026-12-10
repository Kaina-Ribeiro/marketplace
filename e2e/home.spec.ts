// The home (task 1.5) with the demo data, at a phone width (375 px) and a desktop width
// (1440 px): every section in order, a category filters the showcase on the same page and brings
// it into view, "Ver todos" opens the rest, the FAQ opens one answer at a time, item images load
// from the site's own image route, and nothing scrolls sideways in either theme.
import { expect, test } from '@playwright/test'

const sectionIds = ['mais', 'cats', 'vitrine', 'como', 'perguntas']

test('the home shows every section in order and fits the screen in both themes', async ({
  page,
}) => {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme)
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page.locator('[data-hero]')).toBeVisible()
    const tops = await page.evaluate(
      (ids) => ids.map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? NaN),
      sectionIds,
    )
    expect(tops).toEqual([...tops].sort((a, b) => a - b))
    expect(new Set(tops).size).toBe(tops.length)
    for (const name of [
      'Ranking dos mais vendidos',
      'Itens à venda',
      'Por que comprar aqui',
      'Perguntas frequentes',
    ])
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    expect(fits).toBe(true)
  }
})

test('a category filters the showcase on the same page', async ({ page }) => {
  await page.goto('/')
  const showcase = page.locator('#vitrine')
  const cards = showcase.locator('a.icard:visible')
  const category = page.getByRole('button', { name: /Pérolas/ })

  await category.click()
  await expect(category).toHaveAttribute('aria-pressed', 'true')
  await expect(showcase.locator('.vcount')).toHaveText('3 itens à venda')
  await expect(showcase.locator('.vpill')).toContainText('Pérolas')
  await expect(cards).toHaveCount(3)
  for (const name of await cards.allTextContents()) expect(name).toContain('Pérola')
  // The showcase was far below: the page scrolled down to it.
  await expect
    .poll(() => showcase.evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(page.viewportSize()!.height * 0.6)

  // Clicking the same category again shows everything; so does the pill's X.
  await category.click()
  await expect(category).toHaveAttribute('aria-pressed', 'false')
  await expect(showcase.locator('.vpill')).toBeHidden()
  await category.click()
  await page.getByRole('button', { name: 'Tirar o filtro e ver todos os itens' }).click()
  await expect(showcase.locator('.vpill')).toBeHidden()
  await expect(category).toHaveAttribute('aria-pressed', 'false')
})

test('"Ver todos" opens the rest of the showcase', async ({ page }) => {
  await page.goto('/')
  const showcase = page.locator('#vitrine')
  const more = showcase.getByRole('button', { name: /^Ver todos os \d+ itens$/ })
  const total = Number((await more.textContent())!.match(/\d+/)![0])
  await expect(showcase.locator('a.icard:visible')).toHaveCount(12)
  await more.click()
  await expect(showcase.locator('a.icard:visible')).toHaveCount(total)
  await expect(more).toBeHidden()
})

test('the FAQ opens one answer at a time', async ({ page }) => {
  await page.goto('/')
  const faq = page.locator('#perguntas')
  const questions = faq.locator('button.faq-q')
  await expect(questions.first()).toHaveAttribute('aria-expanded', 'true')
  await questions.nth(1).click()
  await expect(questions.nth(1)).toHaveAttribute('aria-expanded', 'true')
  await expect(questions.first()).toHaveAttribute('aria-expanded', 'false')
  await expect(faq.locator('.hm-faq-i p:visible')).toHaveCount(1)
})

test('item images load from the site itself', async ({ page }) => {
  await page.goto('/')
  const image = page.locator('#vitrine a.icard img').first()
  await image.scrollIntoViewIfNeeded()
  expect(await image.getAttribute('src')).toMatch(/^\/imagens\/[0-9a-f-]{36}\/thumb\.webp$/)
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  const response = await page.request.get((await image.getAttribute('src'))!)
  expect(response.headers()['content-type']).toBe('image/webp')
  expect(response.headers()['cache-control']).toContain('immutable')
})
