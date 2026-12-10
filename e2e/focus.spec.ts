// Focus: every field shows one ring, and only one, in the shape of the box the visitor sees. It checks the
// production build, where the order of the CSS rules is the one that ships, at both widths and on both
// phones (playwright.config.ts). It only looks: nothing is sent, so it runs next to the catalog tests.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { openPanel } from './open-panel'

const demoSite = 'http://127.0.0.1:3101'

// Without transitions, the ring is complete as soon as the field has the focus.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

/** What draws a ring when `control` has the focus: itself or a box around it. */
async function rings(control: Locator): Promise<{ box: string; rounded: boolean }[]> {
  await control.scrollIntoViewIfNeeded()
  await control.focus()
  await expect(control).toBeFocused()
  return control.evaluate((field: HTMLElement) => {
    const look = () => {
      const boxes: { element: Element; outline: string; shadow: string; rounded: boolean }[] = []
      for (let at: Element | null = field; at && at !== document.body; at = at.parentElement) {
        const style = getComputedStyle(at)
        const outlined = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
        boxes.push({
          element: at,
          outline: outlined ? style.outline : '',
          shadow: style.boxShadow,
          rounded: parseFloat(style.borderTopLeftRadius) >= 8,
        })
        // A see-through control (the checkbox under its drawing) shows no ring of its own.
        if (style.opacity === '0') boxes.pop()
      }
      return boxes
    }
    const focused = look()
    field.blur()
    const resting = look()
    return (
      focused
        // The seam of the panel's parchment is an outline too, and it is always there.
        .filter(
          ({ outline, shadow }, at) =>
            (outline && outline !== resting[at]?.outline) || shadow !== resting[at]?.shadow,
        )
        .map(({ element, rounded }) => ({ box: element.className || element.tagName, rounded }))
    )
  })
}

async function expectOneRing(control: Locator, box: string) {
  expect(await rings(control)).toEqual([{ box, rounded: true }])
}

const search = (page: Page) => page.getByRole('searchbox', { name: 'Buscar itens' })

test('the searches and the sort box have one ring, on the box the visitor sees', async ({
  page,
}) => {
  const isPhone = (page.viewportSize()?.width ?? 0) < 1000
  await page.goto('/')
  await expectOneRing(search(page), 'hm-search')
  await page.goto('/itens')
  await expectOneRing(search(page), isPhone ? 'ct-search' : 'ct-find')
  await expectOneRing(page.getByLabel('Ordenar por'), 'ct-sel')
})

test('the button inside the pill has its own ring, and the pill has none', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1000, 'on a phone the button is under the pill')
  for (const path of ['/', '/itens']) {
    await page.goto(path)
    await search(page).focus()
    await page.keyboard.press('Tab')
    const button = page.locator('.hm-search-go, .ct-go')
    expect(await rings(button), path).toHaveLength(1)
  }
})

test('the fields of the panel have one ring each', async ({ page }) => {
  await openPanel(page)
  await page.getByRole('link', { name: 'Abrir o chat' }).click()
  await expectOneRing(page.getByLabel('Mensagem para o comprador'), 'pd-in')
  await page.getByRole('button', { name: 'Corrigir o nick' }).click()
  await expectOneRing(page.getByLabel('Nick no Orbelia'), 'co-in')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  // With the keyboard: after a click, a checkbox shows no ring.
  await page.getByRole('button', { name: 'Cancelar e devolver o Pix' }).press('Enter')
  await expectOneRing(page.getByRole('checkbox', { name: /Já devolvi/ }), 'co-check')
  await page.goto(`${demoSite}/painel?ver=todos`)
  await expectOneRing(page.getByRole('searchbox', { name: 'Buscar pedido' }), 'pn-in')

  await page.goto(`${demoSite}/painel/itens`)
  await expectOneRing(page.getByRole('searchbox', { name: 'Buscar item' }), 'pn-bfind')
  await page.getByRole('button', { name: /Cristais/ }).click()
  await expectOneRing(page.getByLabel(/^Preço de /), 'pn-num')
  await expectOneRing(page.getByLabel(/^Estoque de /), 'pn-step')
  await page.goto(`${demoSite}/painel/itens/novo`)
  await expectOneRing(page.getByLabel('Nome do item'), 'pn-name q-co')
  await expectOneRing(page.getByRole('radio', { name: 'Comum' }), 'pn-q q-co')
  await expectOneRing(page.getByLabel('Categoria'), 'pn-in')
  await expectOneRing(page.getByLabel('Valor do atributo 1'), 'INPUT')
})

test('the fields of "Loja" have one ring each', async ({ page }) => {
  await openPanel(page)
  const store = `${demoSite}/painel/loja`
  await page.goto(store)
  await expectOneRing(page.getByLabel('Enviar em até, em minutos'), 'pn-fill')
  await expectOneRing(page.getByLabel('Valor mínimo por compra'), 'pn-val')
  await expectOneRing(page.getByLabel('CNPJ'), 'pn-in')
  await page.goto(`${store}/textos`)
  await expectOneRing(page.getByRole('textbox', { name: 'Texto' }), 'TEXTAREA')
  await page.goto(`${store}/pessoas`)
  await expectOneRing(page.getByRole('searchbox', { name: 'Buscar pessoa' }), 'pn-in')
  await expectOneRing(page.getByLabel('Papel de Lumi'), 'pn-in is-quiet')
})

test('the fields of the login, the checkout, the chat and the review have one ring each', async ({
  page,
}) => {
  await page.goto(`${demoSite}/entrar`)
  await expectOneRing(page.getByLabel('E-mail'), 'co-in')
  await expectOneRing(page.getByLabel('Senha'), 'co-in')

  await page.getByLabel('E-mail').fill('comprador@marketplace.test')
  await page.getByLabel('Senha').fill('marketplace-e2e')
  await page.getByRole('button', { name: 'Entrar com a conta de teste' }).click()
  await expect(page).toHaveURL(`${demoSite}/`)

  await page.goto(`${demoSite}/comprar/perola-de-forca-nivel-4`)
  await expectOneRing(page.getByLabel('Nick no Orbelia'), 'co-in')
  await expectOneRing(page.getByLabel('Digite o nick de novo'), 'co-in')
  await expectOneRing(page.getByRole('checkbox', { name: /LV 20/ }), 'co-check')
  await expectOneRing(page.getByRole('checkbox', { name: /Li e aceito/ }), 'co-check')

  await page.goto(`${demoSite}/minhas-compras`)
  await page.getByRole('link', { name: /Enviado no correio do jogo/ }).click()
  await expectOneRing(page.getByLabel('Mensagem para o vendedor'), 'pd-in')

  await page.goto(`${demoSite}/minhas-compras`)
  await page
    .getByRole('link', { name: /Entregue/ })
    .first()
    .click()
  // With the keyboard: after a touch, a star shows no ring.
  await page.getByRole('button', { name: 'Avaliar o item' }).press('Enter')
  await expectOneRing(page.getByRole('radio', { name: '4 estrelas' }), 'pd-star')
  await expectOneRing(page.getByLabel('Comentário'), 'pd-rta')
})
