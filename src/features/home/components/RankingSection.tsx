// "Ranking dos mais vendidos" (#mais), in the two modes of getHomeRanking(). `picks`, the owner's
// order, shows only what is true without sales: title, the level note, positions and
// medals, items, prices, stock, seller and the buttons. `sales` adds what the artboards draw from
// the numbers of the week: subtitle, "41 vendidos na semana", the "Na semana" column, the up/down
// markers and "Atualizado toda segunda-feira…". A number an item does not have is left out.
import Link from 'next/link'
import { priceNote, stockLine } from '@/features/catalog/domain/card'
import { itemHref } from '@/features/catalog/domain/item-page'
import {
  movementMark,
  ratingAverage,
  reviewsLabel,
  salesLabel,
  soldLabel,
} from '@/features/catalog/domain/numbers'
import type { HomeRanking, HomeRankingEntry } from '@/features/catalog/server/home'
import { formatBRL } from '@/lib/money'
import { Price } from '@/lib/ui/Price'
import { Slot } from '@/lib/ui/Slot'
import { Star } from '@/lib/ui/Star'
import { Stock } from '@/lib/ui/Stock'
import { RowArrow } from './parts'

const ROW_TONE: Record<number, 'ms' | 'mb'> = { 2: 'ms', 3: 'mb' }

/** The note every buyer must read first: items only reach characters from level 20. */
function LevelNote() {
  return (
    <p role="note" className="hm-note">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="none" stroke="var(--violet)" strokeWidth="1.8" />
        <path
          d="M12 11v6M12 7.6v.1"
          stroke="var(--violet)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span>
        <strong>Antes de comprar:</strong> os itens só chegam em personagens{' '}
        <strong>nível 20 ou mais</strong>.
      </span>
    </p>
  )
}

/** The first place: the big card on the left (on top on phones). */
function TopCard({ entry }: { entry: HomeRankingEntry }) {
  const { weeklySales, rating } = entry
  return (
    <article className="card hm-top">
      <div className="hm-top-art">
        <span className="hm-top-badges">
          <span className="medal g hm-medal">{entry.position}º</span>
          {weeklySales !== null ? <span className="hm-top-tag">Mais vendido da semana</span> : null}
        </span>
        {/* The name is the heading below: alt="" says it once (audit 2026-12-09, C02). */}
        <Slot size="hm-s-top" tone="mg" src={entry.image?.full} />
      </div>
      <div className="hm-top-body">
        <span className="hm-top-cat">
          <strong>{entry.category.name}</strong>
          {weeklySales !== null ? ` · ${soldLabel(weeklySales)}` : null}
        </span>
        <h3>{entry.name}</h3>
        <span className="hm-top-meta">
          {rating ? (
            <span>
              <Star /> {ratingAverage(rating.average)} ({reviewsLabel(rating.count)})
            </span>
          ) : null}
          <span>
            Vendido por <strong>{entry.sellerName}</strong>
          </span>
        </span>
        <span className="hm-top-foot">
          <span className="hm-top-price">
            {entry.separatePriceCents !== null ? (
              <span className="old">{formatBRL(entry.separatePriceCents)}</span>
            ) : null}
            <Price cents={entry.priceCents} className="hm-pr-38" />
            <span className="hm-top-note">{priceNote(entry.saleUnit)}</span>
          </span>
          <Link href={itemHref(entry)} className="btn btn-cta hm-buy">
            Comprar agora
          </Link>
        </span>
      </div>
    </article>
  )
}

/**
 * One row of places 2 and below. With `sales`, the week is a column on wide screens (`wk`) and a
 * line under the name on phones (`hm-row-w`); the CSS shows one of them.
 */
function Row({ entry, sales }: { entry: HomeRankingEntry; sales: boolean }) {
  const { weeklySales, rating } = entry
  const mark = entry.movement ? movementMark(entry.movement) : null
  return (
    <Link href={itemHref(entry)} className="trow hm-row">
      <span className="rk">
        <strong>{entry.position}º</strong>
        {mark ? (
          <span
            className={`mv ${mark.className}`}
            role="img"
            title={mark.label}
            aria-label={mark.label}
          >
            {mark.text}
          </span>
        ) : null}
      </span>
      <Slot size="hm-s-row" tone={ROW_TONE[entry.position]} src={entry.image?.thumb} />
      <span className="hm-row-m">
        <strong className="ell hm-row-n">{entry.name}</strong>
        <span className="meta">
          {entry.category.name}
          {rating ? (
            <>
              {' · '}
              <Star /> {ratingAverage(rating.average)} ({rating.count})
            </>
          ) : null}
        </span>
        {weeklySales !== null ? (
          <span className="hm-row-w">
            <strong>{weeklySales}</strong> {salesLabel(weeklySales)} na semana
          </span>
        ) : null}
      </span>
      {sales ? (
        <span className="wk">
          {weeklySales !== null ? (
            <>
              <strong>{weeklySales}</strong>
              <span>{salesLabel(weeklySales)}</span>
            </>
          ) : null}
        </span>
      ) : null}
      <span className="pc">
        {entry.separatePriceCents !== null ? (
          <span className="old">{formatBRL(entry.separatePriceCents)}</span>
        ) : null}
        <Price cents={entry.priceCents} className="hm-pr-row" />
        <Stock line={stockLine(entry.availableStock)} />
      </span>
      <RowArrow />
    </Link>
  )
}

/** The ranking section; nothing at all when no item is ranked. */
export function RankingSection({ ranking }: { ranking: HomeRanking }) {
  const [top, ...rows] = ranking.entries
  if (!top) return null
  const sales = ranking.mode === 'sales'
  return (
    <section id="mais" className="hm-mais">
      <div className="hm-wrap">
        <div className="rs-rkh">
          <div>
            <h2 className="hm-h2">Ranking dos mais vendidos</h2>
            {sales ? (
              <p className="hm-rsub">
                Os itens que mais saíram nos últimos 7 dias, com preço à vista no Pix.
              </p>
            ) : null}
          </div>
          <LevelNote />
        </div>
        <div className="rs-rk">
          <TopCard entry={top} />
          <div className={sales ? 'hm-rlist hm-sales' : 'hm-rlist'}>
            {rows.length > 0 ? (
              <div className="thead hm-thead">
                <span>Posição</span>
                <span />
                <span>Item</span>
                {sales ? <span className="hm-th-wk">Na semana</span> : null}
                <span className="hm-th-pc">Preço</span>
                <span className="hm-th-go" />
              </div>
            ) : null}
            {rows.map((entry) => (
              <Row key={entry.slug} entry={entry} sales={sales} />
            ))}
            <div className="hm-rfoot">
              {sales ? (
                <span>Atualizado toda segunda-feira, pelas vendas dos últimos 7 dias</span>
              ) : null}
              <Link href="/itens" className="lnk">
                Ver todos os itens
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
