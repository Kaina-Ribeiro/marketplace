// The widths between the phone and the desktop, where a page can break with nobody looking: a narrow
// phone, the tablets and a small laptop. The site cuts what goes past its side (`overflow: clip`), so
// "no sideways scroll" does not see it: here the boxes themselves are measured.
import { expect, test, type Page } from '@playwright/test'
import { openPanel } from './open-panel'

const WIDTHS = [320, 390, 431, 600, 700, 768, 820, 900, 1000, 1024, 1100, 1199, 1280, 1920]

// The demo mode fills the cards (rating, sales), their widest state.
test.use({ baseURL: 'http://127.0.0.1:3101', contextOptions: { reducedMotion: 'reduce' } })
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, 'it sets its own widths: once is enough')

async function atEachWidth(page: Page, path: string, check: (width: number) => Promise<void>) {
  await page.goto(path)
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await check(width)
  }
}

for (const path of ['/', '/itens'])
  test(`the header of ${path} fits every width`, async ({ page }) => {
    await atEachWidth(page, path, async (width) => {
      const cut = await page
        .locator('header')
        .first()
        .locator('a:visible, button:visible')
        .evaluateAll((controls) =>
          controls
            .map((control) => ({ text: control.textContent, box: control.getBoundingClientRect() }))
            .filter(({ box }) => box.left < 0 || box.right > innerWidth)
            .map(({ text }) => text),
        )
      expect(cut, `${width} px`).toEqual([])
    })
  })

for (const [path, grid] of [
  ['/', '#vitrine .vgrid'],
  ['/itens', '.ct-grid'],
] as const)
  test(`what a card of ${path} says stays inside it, and its badges don't meet`, async ({
    page,
  }) => {
    await atEachWidth(page, path, async (width) => {
      const broken = await page.locator(`${grid} .vr:visible`).evaluateAll((cards) =>
        cards.flatMap((card) => {
          const side = card.getBoundingClientRect()
          const out = [...card.querySelectorAll('.vr-body *')]
            .map((part) => part.getBoundingClientRect())
            .some((box) => box.width > 0 && (box.left < side.left || box.right > side.right))
          const [quality, tag] = ['.vr-q', '.vr-tag'].map((badge) =>
            card.querySelector(badge)?.getBoundingClientRect(),
          )
          const met =
            quality &&
            tag &&
            quality.right > tag.left &&
            quality.bottom > tag.top &&
            tag.bottom > quality.top
          const cut = [...card.querySelectorAll('.vr-tag')].some(
            (badge) => badge.scrollHeight > badge.clientHeight,
          )
          return out || met || cut ? [card.textContent.slice(0, 40)] : []
        }),
      )
      expect(broken, `${width} px`).toEqual([])
    })
  })

test('what the panel says stays inside its box at every width', async ({ page }) => {
  await openPanel(page)
  const order = await page.getByRole('link', { name: 'Abrir o chat' }).getAttribute('href')
  const items = ['/painel/itens', '/painel/itens/novo-kit']
  const store = ['', '/textos', '/mais-vendidos', '/pessoas'].map((path) => `/painel/loja${path}`)
  const orders = ['/painel', '/painel?ver=enviados', '/painel?ver=todos', order!]
  for (const path of [...orders, ...items, ...store])
    await atEachWidth(page, path, async (width) => {
      const out = await page
        .locator(
          `.pn-letter, .pn-next, .pn-own, .pn-tabs, .pn-hd .it-hd-in, .pn-stamp, .pn-save,
           .pn-btabs, .pn-sheet, .pn-piece, .pn-deal, .pn-photo,
           .pn-side, .pn-promise, .pn-rules, .pn-firm, .pn-write, .pn-rank li, .pn-team li, .pn-ppl li`,
        )
        .filter({ visible: true })
        .evaluateAll((boxes) =>
          boxes.flatMap((box) => {
            const side = box.getBoundingClientRect()
            // On a phone the bar that saves is no box: its parts belong to the page.
            if (side.width === 0) return []
            return [...box.querySelectorAll('p, strong, b, span, a, button, dd')]
              .filter((part) => !part.closest('.sr-only, .pn-hd .fl-acc-n, .pn-copy span'))
              .filter((part) => {
                const { width, left, right } = part.getBoundingClientRect()
                return width > 1 && (left < side.left - 1 || right > side.right + 1)
              })
              .map((part) => `${box.className}: ${part.textContent.slice(0, 40)}`)
          }),
        )
      expect(out, `${path} at ${width} px`).toEqual([])
    })
})

for (const path of [
  '/',
  '/itens',
  '/kit/kit-ronin-feminino-completo',
  '/painel',
  '/painel?ver=todos',
  '/painel/pedido',
  '/painel/itens',
  '/painel/itens/novo-kit',
  '/painel/loja',
  '/painel/loja/textos',
  '/painel/loja/mais-vendidos',
  '/painel/loja/pessoas',
])
  test(`nothing lies over a link or a button of ${path}`, async ({ page }) => {
    if (path.startsWith('/painel')) await openPanel(page)
    if (path === '/painel/pedido') {
      await page.getByRole('link', { name: 'Abrir o chat' }).click()
      await expect(page).toHaveURL(/\/painel\/pedido\/\d+$/)
    }
    await atEachWidth(page, path === '/painel/pedido' ? page.url() : path, async (width) => {
      const covered = await page.locator('main :is(a, button):visible').evaluateAll((controls) =>
        controls
          .filter((control) => {
            // The buying bar of a phone is fixed over the page on purpose.
            if (control.closest('.it-bar')) return false
            control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
            const box = control.getClientRects()[0]!
            const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
            return !control.contains(at)
          })
          .map((control) => control.textContent),
      )
      expect(covered, `${width} px`).toEqual([])
    })
  })

test('the whole chip under the home search answers the click', async ({ page }) => {
  await atEachWidth(page, '/', async (width) => {
    const covered = await page.locator('.hm-chips .chip').evaluateAll((chips) =>
      chips
        .filter((chip) => {
          const box = chip.getBoundingClientRect()
          const at = document.elementFromPoint(box.left + box.width / 2, box.bottom - 3)
          return !chip.contains(at)
        })
        .map((chip) => chip.textContent),
    )
    expect(covered, `${width} px`).toEqual([])
  })
})

test('no star of the home lies behind a word', async ({ page }) => {
  await atEachWidth(page, '/', async (width) => {
    const touched = await page.evaluate(() => {
      const words: DOMRect[] = []
      for (const part of document.querySelectorAll('header, .rs-ht')) {
        const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
        while (texts.nextNode()) {
          const range = document.createRange()
          range.selectNodeContents(texts.currentNode)
          words.push(...[...range.getClientRects()].filter((box) => box.width > 2))
        }
      }
      return [...document.querySelectorAll('.hm-stars span')]
        .map((star) => star.getBoundingClientRect())
        .filter((star) => star.width > 0)
        .filter((star) =>
          words.some(
            (word) =>
              star.right > word.left &&
              star.left < word.right &&
              star.bottom > word.top + 2 &&
              star.top < word.bottom - 2,
          ),
        )
        .map((star) => `${Math.round(star.left)}, ${Math.round(star.top)}`)
    })
    expect(touched, `${width} px`).toEqual([])
  })
})
