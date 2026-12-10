'use client'
// The editor of the legal texts (the panel prototype, #textos-dona): the Markdown on one side and, on the other, the
// page drawn by the same pieces as the public one.
import { useDeferredValue, useMemo, useRef, useState, type MouseEvent } from 'react'
import { StoreSaveBar } from '@/lib/ui/panel/StoreSaveBar'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { legalPages, NOT_PUBLISHED, savedDay, type LegalPageName } from '../../domain/legal-pages'
import { isEmptyLegalText, parseLegalText } from '../../domain/legal-text'
import { readLegalText } from '../../domain/publish'
import { formatText, type TextFormat } from '../../domain/write'
import { submitText } from '../../server/panel-actions'
import { LegalText, Notice } from '../LegalText'

/** What is on the site of one text; a version that is null was never published. */
export type Published = { text: string; version: number | null; updatedAt: Date | null }

const tabs: readonly [LegalPageName, string][] = [
  ['terms', 'Termos'],
  ['refund', 'Reembolso'],
  ['privacy', 'Privacidade'],
]
const tools: readonly [TextFormat, string][] = [
  ['title', 'Título'],
  ['bold', 'Negrito'],
  ['list', 'Lista'],
]

/** The three texts, one at a time. What was typed in one waits while she is in another. */
export function TextsEditor({ opened }: { opened: Record<LegalPageName, Published> }) {
  const toast = useToast()
  const { pending, problem, send } = useSend()
  const [page, setPage] = useState<LegalPageName>('terms')
  // Kept from when the screen opened, and not from the page the server draws again: a text somebody else
  // published meanwhile is one she did not see, and the server then refuses hers.
  const [published, setPublished] = useState(opened)
  const [drafts, setDrafts] = useState<Record<LegalPageName, string>>({
    terms: opened.terms.text,
    refund: opened.refund.text,
    privacy: opened.privacy.text,
  })
  const [error, setError] = useState<{ page: LegalPageName; text: string } | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const note = useRef<HTMLParagraphElement>(null)

  const draft = drafts[page]
  const { text: live, version, updatedAt } = published[page]
  const read = readLegalText(draft)
  const changed = ('value' in read ? read.value : draft) !== live
  const write = (text: string) => {
    setDrafts({ ...drafts, [page]: text })
    setError(null)
  }

  function format(kind: TextFormat) {
    const field = area.current!
    const { from, to, insert, selected } = formatText(
      kind,
      field.value,
      field.selectionStart,
      field.selectionEnd,
    )
    field.focus()
    field.setSelectionRange(from, to)
    // The way that Ctrl+Z takes back. Where it does not exist, the text is just put there.
    if (!document.execCommand('insertText', false, insert)) {
      field.setRangeText(insert, from, to)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    field.setSelectionRange(...selected)
  }

  function publish() {
    if ('error' in read) {
      setError({ page, text: read.error })
      area.current?.focus()
      return
    }
    const data = new FormData()
    data.set('pagina', page)
    data.set('versao', version === null ? '' : String(version))
    data.set('texto', draft)
    send(
      () => submitText(null, data),
      (answer) => {
        if ('error' in answer) return setError({ page, text: answer.error })
        const { version, updatedAt } = answer.saved
        setPublished((now) => ({ ...now, [page]: { text: read.value, version, updatedAt } }))
        setDrafts((now) => (now[page] === draft ? { ...now, [page]: read.value } : now))
        toast({ text: `${legalPages[page].title}: versão ${version} publicada.` })
        // The button is off now, and the note is what changed.
        note.current?.focus({ preventScroll: true })
      },
    )
  }

  return (
    <>
      <div className="fl-card pn-write">
        <div className="pn-ltabs" role="group" aria-label="Qual texto">
          {tabs.map(([name, label]) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === page}
              onClick={() => setPage(name)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="pn-write-l">
          <div className="pn-write-hd">
            <h2 id="write-title">Texto</h2>
            <div className="pn-tools" role="group" aria-label="Formatar">
              {tools.map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  data-k={kind}
                  // The text keeps the focus, and the phone its keyboard.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => format(kind)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            // One field for each text, so that Ctrl+Z never brings words of another.
            key={page}
            ref={area}
            aria-labelledby="write-title"
            aria-describedby="write-help"
            value={draft}
            onChange={(event) => write(event.target.value)}
          />
          <p className="pn-hint" id="write-help">
            Selecione uma parte do texto e toque num botão. Os sinais ## e ** não aparecem na
            página.
          </p>
        </div>
        <div className="pn-write-r">
          <div className="pn-write-hd">
            <h2>Como fica na página</h2>
          </div>
          <Preview markdown={draft} published={version !== null} />
        </div>
      </div>
      <StoreSaveBar
        note={`${
          version !== null && updatedAt
            ? `No ar: versão ${version}, de ${savedDay(updatedAt)}.`
            : NOT_PUBLISHED
        }${
          page === 'terms'
            ? ' Ao publicar, quem estiver no meio de uma compra aceita os termos de novo.'
            : ''
        }`}
        noteRef={note}
        problem={error?.page === page ? error.text : problem}
      >
        <button
          type="button"
          className="pn-lbtn is-lg"
          disabled={!changed}
          aria-disabled={pending}
          onClick={publish}
        >
          Publicar a versão {(version ?? 0) + 1}
        </button>
      </StoreSaveBar>
    </>
  )
}

/** The page as the buyer reads it. */
function Preview({ markdown, published }: { markdown: string; published: boolean }) {
  const shown = useDeferredValue(markdown)
  const text = useMemo(() => parseLegalText(shown), [shown])
  /** A link of the text opens apart: here it would take the page, and what was typed, away. */
  function openApart(event: MouseEvent<HTMLDivElement>) {
    const link = (event.target as Element).closest('a')
    if (!link || link.target) return
    event.preventDefault()
    window.open(link.href, '_blank', 'noopener')
  }
  return (
    <div className="lg-doc pn-doc" onClickCapture={openApart}>
      {text.notices.map((blocks, index) => (
        <Notice key={index} blocks={blocks} className="lg-note" />
      ))}
      {/* An empty page says that there is no text yet, and here there is one on the site. */}
      {published && isEmptyLegalText(text) ? null : <LegalText text={text} anchors={false} />}
    </div>
  )
}
