'use client'
// "Perguntas frequentes" (#perguntas): an accordion with the first answer open, one open at a
// time (Main.dc.html). The WhatsApp and Discord buttons show only when the store settings have
// the link; without either, the "Fale com a gente" line has no buttons.
import { useId, useState } from 'react'
import type { FaqEntry } from '../domain/faq'

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z"
        fill="none"
        stroke="#1FAF54"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M9.2 8.6c.3-.6.6-.6.9-.6h.6c.2 0 .4.1.5.4l.7 1.7c.1.2 0 .5-.1.7l-.5.6c.6 1.1 1.5 2 2.6 2.6l.6-.5c.2-.2.5-.2.7-.1l1.7.7c.3.1.4.3.4.5v.6c0 .3 0 .6-.6.9-.6.3-1.6.5-3.4-.4a9 9 0 0 1-3.9-3.9c-.9-1.8-.7-2.8-.4-3.4z"
        fill="#1FAF54"
      />
    </svg>
  )
}

function DiscordIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M7.5 6.5h9A3.5 3.5 0 0 1 20 10v4a3.5 3.5 0 0 1-3.5 3.5H15l-3 2.5l-3-2.5H7.5A3.5 3.5 0 0 1 4 14v-4a3.5 3.5 0 0 1 3.5-3.5z"
        fill="#5865F2"
      />
      <circle cx="9.5" cy="12" r="1.3" fill="#FFFFFF" />
      <circle cx="14.5" cy="12" r="1.3" fill="#FFFFFF" />
    </svg>
  )
}

/** The FAQ section. */
export function FaqSection({
  faq,
  whatsappUrl,
  discordUrl,
}: {
  faq: FaqEntry[]
  whatsappUrl: string | null
  discordUrl: string | null
}) {
  const [open, setOpen] = useState(0)
  const baseId = useId()
  return (
    <section id="perguntas" className="hm-faq">
      <div className="rs-faq">
        <div className="hm-faq-h">
          <h2 className="hm-h2">Perguntas frequentes</h2>
          {whatsappUrl || discordUrl ? (
            <p className="hm-sub">Não achou sua dúvida? Fale com a gente.</p>
          ) : null}
          {whatsappUrl || discordUrl ? (
            <span className="hm-faq-links">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  className="btn ctab"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon />
                  WhatsApp
                </a>
              ) : null}
              {discordUrl ? (
                <a href={discordUrl} className="btn ctab" target="_blank" rel="noopener noreferrer">
                  <DiscordIcon />
                  Discord
                </a>
              ) : null}
            </span>
          ) : null}
        </div>
        <div className="hm-faq-list">
          {faq.map((entry, index) => {
            const isOpen = open === index
            const answerId = `${baseId}-a${index}`
            return (
              <div key={entry.question} className="hm-faq-i">
                <button
                  type="button"
                  className="faq-q"
                  aria-expanded={isOpen}
                  aria-controls={answerId}
                  onClick={() => setOpen(isOpen ? -1 : index)}
                >
                  {entry.question}
                  <span className="hm-faq-arrow" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24">
                      <path
                        d="M6 9l6 6l6-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
                <p id={answerId} hidden={!isOpen}>
                  {entry.answer}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
