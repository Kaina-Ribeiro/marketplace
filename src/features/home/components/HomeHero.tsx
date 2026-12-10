// The night hero of the home and the trust strip under it (Main.dc.html from 431 px, the phone
// version of HomeCelular.dc.html up to 430 px; home.css switches between them). The section has
// `data-hero`, which makes the header transparent over it (shell.css). Static words only; the
// "Servidor …" badge names the current game server.
//
// The search box opens the catalog (`/itens?q=…`) and works without JavaScript; the "Mais buscados"
// chips open the same search, and "Kit Ronin" the kit's own page, as the artboard links them.
import Form from 'next/form'
import Link from 'next/link'
import { Fragment, type CSSProperties } from 'react'
import { catalogHref } from '@/features/catalog/domain/filters'
import { SearchIcon } from '@/lib/ui/icons'
import { PauseOffScreen } from '@/lib/ui/PauseOffScreen'
import { desktopStars, phoneStars, type Star } from '../domain/stars'
// Imported, not in public/: Next.js serves it under /_next/static with its hash in the name, cached for a
// year (from public/ it went out with max-age=0; audit 2026-12-09, O10).
import cristais from '../assets/cristais.webp'

const HEADLINE = ['Itens', 'do', 'Orbelia', 'com', 'entrega', 'no', 'correio', 'do', 'jogo']
const CHIPS = ['Cristais', 'Pérolas', 'Pets']
const KIT_CHIP = 'Kit Ronin'
const DESKTOP_FLIGHT = 'M712 600 Q 770 -10 930 300'
const PHONE_FLIGHT = 'M314 6 Q 180 -40 44 62'

function Stars({
  stars,
  unit,
  className,
}: {
  stars: readonly Star[]
  unit: string
  className: string
}) {
  return (
    <div className={className} aria-hidden="true">
      {stars.map(([left, top, size, duration, delay], index) => (
        <span
          key={index}
          style={{
            left: `${left}${unit}`,
            top,
            width: size,
            height: size,
            animationDuration: `${duration}s`,
            animationDelay: `${delay}s`,
          }}
        />
      ))}
    </div>
  )
}

/** The hero: sky, stars, headline, search, the order card and the wave into the page. */
export function HomeHero({
  gameServerName,
  kit,
}: {
  gameServerName: string | null
  /** The kit on sale, for the "Kit Ronin" chip. */
  kit: { slug: string; name: string } | null
}) {
  return (
    <section className="rs-hero" data-hero>
      <PauseOffScreen />
      <div className="hm-sky" aria-hidden="true" />
      <div className="hm-sun" aria-hidden="true" />
      <Stars stars={desktopStars} unit="px" className="hm-stars hm-stars-d" />
      <Stars stars={phoneStars} unit="%" className="hm-stars hm-stars-p" />
      <div className="rs-hf">
        <svg
          aria-hidden="true"
          width="1440"
          height="720"
          viewBox="0 0 1440 720"
          className="hm-flight"
        >
          <path d={DESKTOP_FLIGHT} className="hm-dash" />
        </svg>
        <span
          aria-hidden="true"
          className="hm-ball"
          style={{ offsetPath: `path('${DESKTOP_FLIGHT}')` } as CSSProperties}
        />
        <span aria-hidden="true" className="hm-land" />
        <span aria-hidden="true" className="hm-pulse" />
        <div className="rs-ht">
          {gameServerName ? (
            <span className="rise1 hm-server">
              <span className="hm-server-dot" />
              Servidor {gameServerName}
            </span>
          ) : null}
          <h1 aria-label={HEADLINE.join(' ')}>
            {HEADLINE.map((word, index) => (
              <Fragment key={index}>
                {index > 0 ? ' ' : null}
                <span
                  className="s-bw"
                  style={{ animationDelay: `${(0.15 + index * 0.09).toFixed(2)}s` }}
                >
                  {word}
                </span>
              </Fragment>
            ))}
          </h1>
          <p className="rise2 hm-lead">
            Pague com Pix, acompanhe pelo chat do pedido e receba no correio do seu personagem.
          </p>
          <Form action="/itens" className="rise3 hm-find" role="search">
            <label className="hm-search">
              <span className="hm-search-ic">
                <SearchIcon />
              </span>
              <span className="sr-only">Buscar itens</span>
              <input
                type="search"
                name="q"
                autoComplete="off"
                placeholder="Buscar cristais, pérolas, pets, armas…"
              />
              <button type="submit" className="btn btn-cta hm-search-go">
                Buscar
              </button>
            </label>
            <button type="submit" className="btn btn-cta hm-go">
              <SearchIcon />
              Buscar
            </button>
            <div className="hm-chips">
              <span>Mais buscados:</span>
              {CHIPS.map((chip) => (
                <Link key={chip} href={catalogHref({ search: chip })} className="chip">
                  {chip}
                </Link>
              ))}
              <Link
                href={
                  kit?.name.startsWith(KIT_CHIP)
                    ? `/kit/${kit.slug}`
                    : catalogHref({ search: KIT_CHIP })
                }
                className="chip"
              >
                {KIT_CHIP}
              </Link>
            </div>
          </Form>
        </div>
        <div className="hm-traj" aria-hidden="true">
          <svg width="343" height="84" viewBox="0 0 343 84">
            <path d={PHONE_FLIGHT} className="hm-dash" />
          </svg>
          <span
            className="hm-ball"
            style={{ offsetPath: `path('${PHONE_FLIGHT}')` } as CSSProperties}
          />
          <span className="hm-land" />
          <span className="hm-pulse" />
        </div>
        <div className="rise4 hm-order">
          <span className="hm-delivered">✓ Item entregue no correio</span>
          <div className="hm-chat">
            <div className="hm-chat-hd">
              <span className="hm-avatar hm-avatar-lg">
                L<span className="hm-online" />
              </span>
              <span className="hm-chat-who">
                <strong>Lumi</strong>
                <span>Baú Estelar</span>
              </span>
            </div>
            <div className="hm-chat-order">
              <img src={cristais.src} alt="" width={46} height={46} />
              <span className="hm-chat-what">
                <strong>Cristais, 5 pacotes</strong>
                <span>Pedido 1042, pago no Pix</span>
              </span>
              <strong className="hm-chat-total">R$ 30,00</strong>
            </div>
            <div className="hm-chat-msgs">
              <span>Pix aprovado! Enviando no correio agora.</span>
              <span>Pronto, já está no correio. Confere aí?</span>
              <span className="hm-me">Chegou certinho, valeu!</span>
            </div>
          </div>
        </div>
      </div>
      <svg
        className="rs-wave"
        aria-hidden="true"
        width="1440"
        height="150"
        viewBox="0 0 1440 150"
        preserveAspectRatio="none"
      >
        <path
          d="M0,40 C140,10 260,20 380,36 C520,54 600,30 720,22 C860,12 980,40 1100,34 C1220,28 1330,8 1440,18 L1440,150 L0,150 Z"
          className="hm-wave-hill"
        />
        <path
          d="M0,84 C90,56 190,50 300,70 C360,81 392,94 430,96 A26,18 0 0 0 482,96 C520,94 560,74 640,62 C700,54 730,56 760,60 C860,70 940,84 1010,88 A22,14 0 0 0 1054,90 C1120,80 1200,60 1290,56 C1360,54 1400,60 1440,64 L1440,150 L0,150 Z"
          className="hm-wave-ground"
        />
        <path
          d="M0,84 C90,56 190,50 300,70 C360,81 392,94 430,96 A26,18 0 0 0 482,96 C520,94 560,74 640,62 C700,54 730,56 760,60 C860,70 940,84 1010,88 A22,14 0 0 0 1054,90 C1120,80 1200,60 1290,56 C1360,54 1400,60 1440,64"
          className="hm-wave-l"
        />
      </svg>
      <svg
        className="hm-wave"
        aria-hidden="true"
        width="375"
        height="84"
        viewBox="0 0 375 84"
        preserveAspectRatio="none"
      >
        <path
          d="M0,26 C40,12 74,14 108,22 C150,32 170,18 200,14 C240,9 270,24 300,22 C330,20 352,10 375,12 L375,84 L0,84 Z"
          className="hm-wave-hill"
        />
        <path
          d="M0,50 C30,38 60,36 92,44 C108,48 114,56 124,56 A10,7 0 0 0 144,56 C160,54 176,44 200,40 C220,37 236,40 250,44 C270,49 284,54 300,55 A9,6 0 0 0 316,55 C334,50 354,44 375,44 L375,84 L0,84 Z"
          className="hm-wave-ground"
        />
        <path
          d="M0,50 C30,38 60,36 92,44 C108,48 114,56 124,56 A10,7 0 0 0 144,56 C160,54 176,44 200,40 C220,37 236,40 250,44 C270,49 284,54 300,55 A9,6 0 0 0 316,55 C334,50 354,44 375,44"
          className="hm-wave-l"
        />
      </svg>
    </section>
  )
}

const TRUST = [
  {
    title: 'Pedidos salvos',
    text: 'Histórico e chat guardados',
    icon: (
      <path
        d="M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"
        strokeLinecap="round"
      />
    ),
  },
  {
    title: 'Avise em até 24 h',
    text: 'Pelo chat do pedido',
    icon: (
      <path
        d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: 'Suporte oficial',
    text: 'WhatsApp e Discord da loja',
    icon: (
      <path
        d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1zM20 14h-3v5h2a1 1 0 0 0 1-1z"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: 'Nunca pedimos senha',
    text: 'Só o nick do personagem',
    icon: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" strokeLinejoin="round" />,
  },
]

/** The white strip of four promises over the bottom of the hero. */
export function TrustStrip() {
  return (
    <div className="hm-trust">
      <div className="hm-wrap">
        <div className="rs-trust">
          {TRUST.map((entry) => (
            <div key={entry.title} className="hm-trust-i">
              <span className="hm-trust-ic">
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                  {entry.icon}
                </svg>
              </span>
              <span className="hm-trust-t">
                <strong>{entry.title}</strong>
                <span>{entry.text}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
