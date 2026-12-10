// Site footer, with the words and order of the artboards. The business data and the WhatsApp and
// Discord links come from the `settings` row (passed in by the root layout): an empty value is
// not rendered, so the footer never shows a placeholder in brackets.
//
// The home sections are SamePageLink: clicked again on the home, they still scroll.
//
// The two "Segurança" lines, which point at "#" in the artboards, are <a> without href: same look, not
// focusable, no destination yet.
import Link from 'next/link'
import { legalPages } from '@/features/legal/domain/legal-pages'
import { copyrightYear, legalParts, safeExternalUrl, type LegalValues } from '../domain/footer'
import { BrandMark } from './icons'
import { SamePageLink } from './SamePageLink'

/** The settings values the footer reads. */
export type FooterSettings = LegalValues & {
  whatsappUrl: string | null
  discordUrl: string | null
}

/** The footer of every page; `settings` is null on a database without the settings row. */
export function SiteFooter({ settings }: { settings: FooterSettings | null }) {
  const legal = settings ? legalParts(settings) : []
  const whatsappUrl = safeExternalUrl(settings?.whatsappUrl)
  const discordUrl = safeExternalUrl(settings?.discordUrl)

  return (
    <footer className="it-ft">
      <div className="it-ft-a">
        <strong>Quer vender seus itens aqui?</strong>
        <span>Em breve abrimos vagas para novos vendedores.</span>
      </div>
      <div className="it-ft-b">
        <div className="it-ft-brand">
          <span>
            <BrandMark />
            <strong>Baú Estelar</strong>
          </span>
          <span className="it-ft-txt">
            Loja independente de itens do Orbelia. Não temos ligação com os desenvolvedores do jogo.
          </span>
        </div>
        <div className="it-ft-col">
          <strong>Loja</strong>
          <SamePageLink href="/#mais" className="lnk">
            Mais vendidos
          </SamePageLink>
          <SamePageLink href="/#cats" className="lnk">
            Categorias
          </SamePageLink>
          <SamePageLink href="/#como" className="lnk">
            Como funciona
          </SamePageLink>
        </div>
        <div className="it-ft-col">
          <strong>Ajuda</strong>
          <SamePageLink href="/#perguntas" className="lnk">
            Perguntas frequentes
          </SamePageLink>
          {whatsappUrl ? (
            <a href={whatsappUrl} className="lnk" target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          ) : null}
          {discordUrl ? (
            <a href={discordUrl} className="lnk" target="_blank" rel="noopener noreferrer">
              Discord
            </a>
          ) : null}
        </div>
        <div className="it-ft-col">
          <strong>Segurança</strong>
          <a className="lnk">Pix com aprovação na hora</a>
          <a className="lnk">Nunca chamamos você no privado primeiro</a>
        </div>
      </div>
      <div className="it-ft-c">
        <div className="it-ft-legal">
          <span>© {copyrightYear(new Date())} Baú Estelar. Todos os direitos reservados.</span>
          {legal.length > 0 ? (
            <span className="it-ft-parts">
              <span>
                {legal.map((part) => (
                  <span key={part}>{part}</span>
                ))}
              </span>
            </span>
          ) : null}
        </div>
        <div className="it-ft-links">
          {Object.values(legalPages).map(({ path, title }) => (
            <Link key={path} href={path} className="lnk">
              {title}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  )
}
