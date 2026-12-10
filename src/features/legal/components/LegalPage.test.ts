// The HTML of a legal page: what the owner typed, and nothing that can run.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { demoLegalTexts } from '@/features/demo/domain/demo-legal-texts'
import { LegalPage } from './LegalPage'

const render = (markdown: string | null, updatedAt: Date | null = null) =>
  renderToStaticMarkup(createElement(LegalPage, { page: 'terms', markdown, updatedAt }))
const anchors = (html: string) => [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1])

describe('LegalPage', () => {
  it('numbers the sections and lists them in "Nesta página", on the side and in the phone box', () => {
    const html = render('## Nível\n\nUm.\n\n## Nível\n\nDois.')
    expect(anchors(html)).toEqual(['nivel', 'nivel-2', 'nivel', 'nivel-2'])
    expect(html).toContain('<small>2 seções</small>')
    expect(html).toMatch(/<h2 id="nivel-2"[^>]*><span[^>]*>2<\/span>Nível<\/h2>/)
    expect(render('## Nível\n\nUm.')).toContain('<small>1 seção</small>')
  })

  it('shows the day the text was saved, in Brazil, and no line without one', () => {
    const at = new Date('2026-12-04T01:00:00Z')
    expect(render('## Pix', at)).toContain('Versão de 3 de dezembro de 2026')
    expect(render('## Pix')).not.toContain('Versão de')
  })

  it.each(['', '   \n', null])('says that there is no text yet when it is %j', (markdown) => {
    const html = render(markdown, new Date())
    expect(html).toContain('Este texto ainda não foi publicado.')
    expect(html).not.toContain('Nesta página')
    expect(html).not.toContain('Versão de')
  })

  it('shows a text without headings, without the index', () => {
    const html = render('Só um parágrafo.')
    expect(html).toContain('<p>Só um parágrafo.</p>')
    expect(html).not.toContain('Nesta página')
  })

  it('never turns typed HTML into markup', () => {
    const html = render(
      '## Oi <img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n- <iframe src="https://a.com"></iframe>\n\n> <b onclick="x()">oi</b>',
    )
    expect(html).not.toMatch(/<(script|img|iframe|b)\b/)
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('links only to safe addresses, and opens other sites apart', () => {
    const html = render(
      '[mal](javascript:alert(1)) [bom](https://a.com/) [reembolso](/reembolso) [loja](mailto:a@b.com)',
    )
    expect(html).not.toContain('javascript:')
    expect(html).toContain('mal ')
    expect(html).toContain(
      '<a href="https://a.com/" target="_blank" rel="noopener noreferrer">bom</a>',
    )
    expect(html).toContain('<a href="/reembolso">reembolso</a>')
    expect(html).toContain('<a href="mailto:a@b.com">loja</a>')
  })
})

describe('the demo texts', () => {
  it.each([
    ['terms', demoLegalTexts.termsText, 10],
    ['refund', demoLegalTexts.refundText, 6],
    ['privacy', demoLegalTexts.privacyText, 7],
  ])('%s: every section of the artboard, marked as provisional', (_, markdown, sections) => {
    const html = render(markdown)
    expect(html).toContain(`<small>${sections} seções</small>`)
    expect(html).toContain('<strong>Texto provisório.</strong> O texto final destas páginas')
    expect(html.match(/<span class="lg-tag">Texto provisório<\/span>/g)).toHaveLength(sections)
  })
})
