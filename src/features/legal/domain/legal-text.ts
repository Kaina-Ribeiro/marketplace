// The legal texts are Markdown the owner types in the panel (`settings.termsText`, `refundText`,
// `privacyText`). This turns one into the pieces the pages know how to draw (components/LegalText.tsx):
// nothing else reaches the page, so a text can never carry HTML, a script or an unsafe link.
import { Lexer, Tokenizer, type Token, type Tokens } from 'marked'

/** A piece of a line. `href` is always a safe address. */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong' | 'em' | 'del'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] }
  | { kind: 'break' }

/** A block of a section. */
export type Block =
  | { kind: 'paragraph' | 'subheading'; children: Inline[] }
  /** A quote (`> …`): the box with the "i". */
  | { kind: 'notice'; blocks: Block[] }
  /** A line that is only `` `code` ``: the dashed tag ("Texto provisório"). */
  | { kind: 'tag'; text: string }
  /** `start` is the first number; null for a list without numbers. */
  | { kind: 'list'; start: number | null; items: Block[][] }
  | { kind: 'rule' }

export type LegalSection = {
  /** The anchor: the title without accents or signs, distinct in the page. */
  id: string
  number: number
  title: string
  blocks: Block[]
}

export type LegalText = {
  /** The quotes that open the text: notices about the whole page. */
  notices: Block[][]
  /** What comes before the first heading. */
  intro: Block[]
  /** One per `#` or `##` heading, in order. A smaller heading stays inside its section. */
  sections: LegalSection[]
}

/** Whether there is nothing to show. */
export const isEmptyLegalText = ({ notices, intro, sections }: LegalText) =>
  notices.length + intro.length + sections.length === 0

const off = () => undefined

/**
 * Markdown without what a legal text has no use for. What is switched off stays in the page as the
 * plain words that were typed: HTML (block and inline), code blocks, tables, headings underlined with
 * dashes, and link definitions (which would make a line like "[Prazo]: 24h" disappear).
 */
class LegalTokenizer extends Tokenizer {
  override html = off
  override tag = off
  override code = off
  override fences = off
  override table = off
  override lheading = off
  override def = off
}

/** Reads a stored text; an empty one has no pieces. */
export function parseLegalText(markdown: string | null): LegalText {
  // `breaks`: the owner's Enter is a new line on the page.
  const lexer = new Lexer({ gfm: true, breaks: true, tokenizer: new LegalTokenizer() })
  const notices: Block[][] = []
  const intro: Block[] = []
  const sections: LegalSection[] = []
  const usedIds = new Set<string>()

  for (const token of lexer.lex(markdown ?? '') as Tokens.Generic[]) {
    if (token.type === 'heading' && token.depth <= 2) {
      const title = plainText(toInlines(token.tokens)).trim()
      const id = distinctId(title, usedIds)
      sections.push({ id, number: sections.length + 1, title, blocks: [] })
      continue
    }
    for (const block of toBlocks([token])) {
      const section = sections.at(-1)
      if (section) section.blocks.push(block)
      else if (block.kind === 'notice' && intro.length === 0) notices.push(block.blocks)
      else intro.push(block)
    }
  }
  return { notices, intro, sections }
}

function toBlocks(tokens: Token[] = []): Block[] {
  return (tokens as Tokens.Generic[]).flatMap((token): Block[] => {
    switch (token.type) {
      case 'space':
        return []
      case 'heading':
        return [{ kind: 'subheading', children: toInlines(token.tokens) }]
      case 'blockquote':
        return [{ kind: 'notice', blocks: toBlocks(token.tokens) }]
      case 'list': {
        const list = token as Tokens.List
        return [
          {
            kind: 'list',
            start: list.ordered ? Number(list.start) : null,
            items: list.items.map((item) => toBlocks(item.tokens)),
          },
        ]
      }
      case 'hr':
        return [{ kind: 'rule' }]
      default: {
        const [only, ...rest] = token.tokens ?? []
        if (only?.type === 'codespan' && rest.length === 0) {
          return [{ kind: 'tag', text: (only as Tokens.Codespan).text }]
        }
        const children = token.tokens ? toInlines(token.tokens) : [toText(token.raw.trim())]
        return [{ kind: 'paragraph', children }]
      }
    }
  })
}

function toInlines(tokens: Token[] = []): Inline[] {
  const pieces = (tokens as Tokens.Generic[]).flatMap((token): Inline[] => {
    switch (token.type) {
      case 'strong':
      case 'em':
      case 'del':
        return [{ kind: token.type, children: toInlines(token.tokens) }]
      case 'br':
        return [{ kind: 'break' }]
      case 'link': {
        const children = toInlines(token.tokens)
        const href = safeHref(token.href)
        return href ? [{ kind: 'link', href, children }] : children
      }
      case 'text':
      case 'escape':
      case 'codespan':
      case 'image': // Its description: the pages have no images of other sites.
        return [toText(token.text)]
      default:
        return [toText(token.raw)]
    }
  })
  return pieces.reduce<Inline[]>((joined, piece) => {
    const last = joined.at(-1)
    if (last?.kind === 'text' && piece.kind === 'text') last.text += piece.text
    else joined.push(piece)
    return joined
  }, [])
}

const toText = (text: string): Inline => ({ kind: 'text', text })

function plainText(pieces: Inline[]): string {
  return pieces
    .map((piece) => {
      if (piece.kind === 'text') return piece.text
      return piece.kind === 'break' ? ' ' : plainText(piece.children)
    })
    .join('')
}

/**
 * The address of a link: a page of this site ("/reembolso", "#pix"), http(s) or an e-mail. Null for
 * anything else ("javascript:", "//other-site.com"); the link is then only its words.
 */
function safeHref(href: string): string | null {
  // Resolved like the browser does, which ignores tabs and reads "\" as "/".
  const site = 'https://site.invalid'
  const isOfThisSite = href.startsWith('/') || href.startsWith('#')
  if (!isOfThisSite && !/^(https?|mailto):/i.test(href)) return null
  try {
    const url = new URL(href, site)
    if (!isOfThisSite) return url.href
    if (url.origin !== site) return null
    return href.startsWith('#') ? url.hash : url.pathname + url.search + url.hash
  } catch {
    return null
  }
}

/** "Ligação com o Orbelia" → "ligacao-com-o-orbelia", then "…-2" for the next equal one. */
function distinctId(title: string, used: Set<string>): string {
  const base =
    title
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'secao'
  let id = base
  for (let next = 2; used.has(id); next += 1) id = `${base}-${next}`
  used.add(id)
  return id
}
