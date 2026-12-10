// A legal page (task 5.2): Termos, Reembolso and Privacidade.dc.html; the phone artboards are the same
// page in a phone-wide container. The text comes from the settings and everything about it (notices,
// sections, index) from its Markdown.
import Link from 'next/link'
import { CrumbArrow } from '@/lib/ui/icons'
import { legalPages, versionLine, type LegalPageName } from '../domain/legal-pages'
import { isEmptyLegalText, parseLegalText } from '../domain/legal-text'
import { LegalIndex } from './LegalIndex'
import { LegalText, Notice } from './LegalText'

/** The whole page; `markdown` is null while the owner has not written this text. */
export function LegalPage({
  page,
  markdown,
  updatedAt,
}: {
  page: LegalPageName
  markdown: string | null
  updatedAt: Date | null
}) {
  const { title, lead } = legalPages[page]
  const text = parseLegalText(markdown)
  const { notices, sections } = text

  return (
    <div className="fl-main lg-main">
      <div className="fl-band" aria-hidden="true" />
      <div className="it-wrap">
        <nav className="it-crumb" aria-label="Você está em">
          <Link href="/" className="lnk">
            Início
          </Link>
          <CrumbArrow />
          <span aria-current="page">{title}</span>
        </nav>
        <div className="lg-head">
          <h1 className="fl-h1">{title}</h1>
          <p className="fl-lead">{lead}</p>
          {updatedAt && !isEmptyLegalText(text) ? (
            <p className="lg-ver">{versionLine(updatedAt)}</p>
          ) : null}
        </div>
        <nav className="lg-tabs" aria-label="Termos e políticas">
          {Object.entries(legalPages).map(([name, { path, title }]) => (
            <Link key={name} href={path} aria-current={name === page ? 'page' : undefined}>
              {title}
            </Link>
          ))}
        </nav>
        {notices.map((blocks, index) => (
          <Notice key={index} blocks={blocks} className="lg-note" />
        ))}
        <div className={sections.length > 0 ? 'lg-grid' : 'lg-grid is-plain'}>
          {sections.length > 0 ? (
            <LegalIndex
              sections={sections.map(({ id, number, title }) => ({ id, number, title }))}
            />
          ) : null}
          <article className="fl-card lg-doc" aria-label={title}>
            <LegalText text={text} />
          </article>
        </div>
      </div>
    </div>
  )
}
