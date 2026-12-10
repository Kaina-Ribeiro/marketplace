// The owner types the legal texts in Markdown: what each piece becomes, and what never gets through.
import { describe, expect, it } from 'vitest'
import { parseLegalText, type Block, type Inline } from './legal-text'

/** The blocks of a text without headings. */
const blocks = (markdown: string): Block[] => parseLegalText(markdown).intro
/** The pieces of a text of one paragraph. */
function inlines(markdown: string): Inline[] {
  const [block, ...rest] = blocks(markdown)
  expect(rest).toEqual([])
  if (block?.kind !== 'paragraph') throw new Error(`Not a paragraph: ${block?.kind}`)
  return block.children
}
const text = (value: string): Inline => ({ kind: 'text', text: value })
const ids = (markdown: string) => parseLegalText(markdown).sections.map((section) => section.id)

describe('sections', () => {
  it('come from the headings, numbered in order, each with its own text', () => {
    const { intro, sections } = parseLegalText(
      'Oi.\n\n## Pagamento\n\nSó por Pix.\n\n# Senha\n\nNão.',
    )
    expect(intro).toEqual([{ kind: 'paragraph', children: [text('Oi.')] }])
    expect(sections).toEqual([
      {
        id: 'pagamento',
        number: 1,
        title: 'Pagamento',
        blocks: [{ kind: 'paragraph', children: [text('Só por Pix.')] }],
      },
      {
        id: 'senha',
        number: 2,
        title: 'Senha',
        blocks: [{ kind: 'paragraph', children: [text('Não.')] }],
      },
    ])
  })

  it('keep a smaller heading inside them', () => {
    const { sections } = parseLegalText('## Pagamento\n\n### Pix\n\nNa hora.')
    expect(sections).toHaveLength(1)
    expect(sections[0]?.blocks[0]).toEqual({ kind: 'subheading', children: [text('Pix')] })
  })

  it('show the words of a heading, without its Markdown or HTML turning into markup', () => {
    const { sections } = parseLegalText('## **Pix** e [cartão](https://a.com) <b>já</b>')
    expect(sections[0]?.title).toBe('Pix e cartão <b>já</b>')
  })

  it('do not exist in an empty text', () => {
    for (const empty of ['', '  \n\n ', null]) {
      expect(parseLegalText(empty)).toEqual({ notices: [], intro: [], sections: [] })
    }
  })
})

describe('anchors', () => {
  it('have no accents, spaces or signs', () => {
    expect(ids('## Ligação com o Orbelia: é, não?')).toEqual(['ligacao-com-o-orbelia-e-nao'])
  })

  it('are distinct for equal headings, also when a heading already looks like the second one', () => {
    expect(ids('## Pix\n\n## Píx\n\n## Pix 2\n\n## PIX')).toEqual([
      'pix',
      'pix-2',
      'pix-2-2',
      'pix-3',
    ])
    expect(ids('## Pix 2\n\n## Pix\n\n## Pix')).toEqual(['pix-2', 'pix', 'pix-3'])
  })

  it('exist for a heading with no letters', () => {
    expect(ids('## ???\n\n## !!!')).toEqual(['secao', 'secao-2'])
  })
})

describe('notices and tags', () => {
  it('a quote that opens the text is a notice of the whole page', () => {
    const { notices, intro, sections } = parseLegalText('> **Texto provisório.** Aviso.\n\n## Pix')
    expect(notices).toEqual([
      [
        {
          kind: 'paragraph',
          children: [{ kind: 'strong', children: [text('Texto provisório.')] }, text(' Aviso.')],
        },
      ],
    ])
    expect(intro).toEqual([])
    expect(sections).toHaveLength(1)
  })

  it('any other quote stays where it was typed', () => {
    const { notices, sections } = parseLegalText('## Pix\n\n> Aviso.')
    expect(notices).toEqual([])
    expect(sections[0]?.blocks[0]?.kind).toBe('notice')
  })

  it('a line that is only `code` is a tag', () => {
    expect(blocks('`Texto provisório`')).toEqual([{ kind: 'tag', text: 'Texto provisório' }])
  })
})

describe('text', () => {
  it('knows bold, italics, line breaks and lists', () => {
    expect(inlines('um **dois** *três*  \nquatro')).toEqual([
      text('um '),
      { kind: 'strong', children: [text('dois')] },
      text(' '),
      { kind: 'em', children: [text('três')] },
      { kind: 'break' },
      text('quatro'),
    ])
    expect(blocks('3. um\n4. dois')).toEqual([
      {
        kind: 'list',
        start: 3,
        items: [
          [{ kind: 'paragraph', children: [text('um')] }],
          [{ kind: 'paragraph', children: [text('dois')] }],
        ],
      },
    ])
    expect(blocks('- um')[0]).toMatchObject({ kind: 'list', start: null })
  })

  it('keeps the brackets of what is still open', () => {
    expect(inlines('Prazo: [a confirmar].')).toEqual([text('Prazo: [a confirmar].')])
  })

  it('loses no word of what it does not know', () => {
    const table = JSON.stringify(blocks('| Dado | Uso |\n|---|---|\n| Nick | Entrega |'))
    for (const word of ['Dado', 'Uso', 'Nick', 'Entrega']) expect(table).toContain(word)
    expect(JSON.stringify(blocks('![Selo da loja](https://a.com/x.png)'))).toContain('Selo da loja')
    expect(JSON.stringify(blocks('    quatro espaços'))).toContain('quatro espaços')
  })
})

describe('raw HTML', () => {
  it('is only text, wherever it is typed', () => {
    const script = '<script>alert(1)</script>'
    expect(inlines(script)).toEqual([text(script)])
    expect(inlines(`Oi ${script}`)).toEqual([text(`Oi ${script}`)])
    expect(inlines('<img src=x onerror=alert(1)>')).toEqual([text('<img src=x onerror=alert(1)>')])
  })
})

describe('links', () => {
  const hrefs = (markdown: string) =>
    inlines(markdown).flatMap((piece) => (piece.kind === 'link' ? [piece.href] : []))

  it.each([
    ['[Pix](https://www.bcb.gov.br/pix)', 'https://www.bcb.gov.br/pix'],
    ['https://www.bcb.gov.br/pix', 'https://www.bcb.gov.br/pix'],
    ['[Reembolso](/reembolso)', '/reembolso'],
    ['[Prazo](/reembolso?a=1#prazo)', '/reembolso?a=1#prazo'],
    ['[Pix](#pix)', '#pix'],
    ['[Fale](mailto:loja@exemplo.com)', 'mailto:loja@exemplo.com'],
    ['loja@exemplo.com', 'mailto:loja@exemplo.com'],
  ])('%s goes to %s', (markdown, href) => {
    expect(hrefs(markdown)).toEqual([href])
  })

  it.each([
    '[clique](javascript:alert(1))',
    '[clique](JaVaScRiPt:alert(1))',
    '[clique](<java\tscript:alert(1)>)',
    '[clique](&#106;avascript:alert(1))',
    '[clique](data:text/html,x)',
    '[clique](vbscript:x)',
    '[clique](//outro-site.com)',
    '[clique](/\\outro-site.com)',
    '[clique](</\t/outro-site.com>)',
    '[clique](outro-site.com)',
    '[clique]()',
  ])('%s keeps the words and loses the address', (markdown) => {
    expect(hrefs(markdown)).toEqual([])
    expect(JSON.stringify(inlines(markdown))).toContain('clique')
  })
})
