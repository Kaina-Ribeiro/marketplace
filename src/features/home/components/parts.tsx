// Small icons the home sections use. Prices, slots and stock lines are shared: src/lib/ui/.

/** The arrow at the end of a ranking row. */
export function RowArrow() {
  return (
    <span className="row-go" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M9 6l6 6l-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

/** The store's mark (the orange tile of BrandMark), as in the "Por que comprar aqui" card. */
export function BrandTile() {
  return (
    <svg width="48" height="48" className="hm-brand-tile" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="0" y="0" width="40" height="40" rx="11" fill="var(--orange)" />
      <path
        d="M20 6.5L22.6 14.4L30.5 17L22.6 19.6L20 27.5L17.4 19.6L9.5 17L17.4 14.4Z"
        fill="var(--ink-night)"
      />
      <path d="M9 31.5H31" stroke="var(--ink-night)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="30.5" cy="8.5" r="1.8" fill="var(--ink-night)" />
    </svg>
  )
}
