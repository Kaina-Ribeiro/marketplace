// Draws the pieces of a legal text (../domain/legal-text.ts). React writes every word as text, so what
// the owner types never becomes markup.
import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { InfoIcon } from '@/lib/ui/icons'
import { NOT_PUBLISHED } from '../domain/legal-pages'
import {
  isEmptyLegalText,
  type Block,
  type Inline,
  type LegalText as Text,
} from '../domain/legal-text'

/**
 * The text on its paper, without the notices that open it. `anchors` are the addresses of the sections: the
 * preview of the editor has none, as it is part of another page.
 */
export function LegalText({ text, anchors = true }: { text: Text; anchors?: boolean }) {
  const { intro, sections } = text
  return (
    <>
      {/* No artboard has a page without its text [proposal]. */}
      {isEmptyLegalText(text) ? (
        <div className="lg-sec">
          <p>{NOT_PUBLISHED}</p>
        </div>
      ) : null}
      {intro.length > 0 ? (
        <div className="lg-sec">
          <Blocks blocks={intro} />
        </div>
      ) : null}
      {sections.map(({ id, number, title, blocks }) => (
        <section key={id} className="lg-sec" aria-labelledby={anchors ? id : undefined}>
          <h2 id={anchors ? id : undefined} tabIndex={anchors ? -1 : undefined}>
            <span className="lg-n" aria-hidden="true">
              {number}
            </span>
            {title}
          </h2>
          <Blocks blocks={blocks} />
        </section>
      ))}
    </>
  )
}

/** The box with the "i" of a quote; `className` places it above the text (`lg-note`). */
export function Notice({ blocks, className }: { blocks: Block[]; className?: string }) {
  return (
    <div className={className ? `it-aviso ${className}` : 'it-aviso'} role="note">
      <InfoIcon />
      <div>
        <Blocks blocks={blocks} />
      </div>
    </div>
  )
}

/** The blocks of a section, in order. */
function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, index) => <BlockView key={index} block={block} />)
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p>
          <Inlines pieces={block.children} />
        </p>
      )
    case 'subheading':
      return (
        <h3>
          <Inlines pieces={block.children} />
        </h3>
      )
    case 'notice':
      return <Notice blocks={block.blocks} />
    case 'tag':
      return <span className="lg-tag">{block.text}</span>
    case 'rule':
      return <hr />
    case 'list': {
      const items = block.items.map((item, index) => (
        <li key={index}>
          <Blocks blocks={item} />
        </li>
      ))
      return block.start === null ? <ul>{items}</ul> : <ol start={block.start}>{items}</ol>
    }
  }
}

function Inlines({ pieces }: { pieces: Inline[] }) {
  return pieces.map((piece, index) => <InlineView key={index} piece={piece} />)
}

function InlineView({ piece }: { piece: Inline }) {
  switch (piece.kind) {
    case 'text':
      return piece.text
    case 'break':
      return <br />
    case 'link':
      return (
        <TextLink href={piece.href}>
          <Inlines pieces={piece.children} />
        </TextLink>
      )
    default: {
      const Tag = piece.kind
      return (
        <Tag>
          <Inlines pieces={piece.children} />
        </Tag>
      )
    }
  }
}

/** A page of this site opens here; another site, in a new tab, like the footer's links. */
function TextLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith('/')) return <Link href={href as Route}>{children}</Link>
  if (!href.startsWith('http')) return <a href={href}>{children}</a>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}
