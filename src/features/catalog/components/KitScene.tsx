// The kit's scene: three slots, the finished kit and the dots that travel between them. Positions
// and timings are the approved ones (Main.dc.html and Kit.dc.html draw the same scene); kit.css
// animates it inside a KitStage. The home's window and the kit page both show it.
import type { CSSProperties } from 'react'
import { CheckIcon } from '@/lib/ui/icons'
import { Slot } from '@/lib/ui/Slot'
import { pieceRoleLabel, type PieceRole } from '../domain/card'
import { pieceWell } from '../domain/piece-picture'
import type { CatalogImage } from '../server/cards'

/** What the scene needs of a kit. */
type SceneKit = {
  name: string
  image: CatalogImage | null
  pieces: { role: PieceRole; image: CatalogImage | null }[]
}

/** The three slots of the scene: top position, entry delay and flight delay (kit.css timings). */
const SLOTS = [
  { top: 0, d: '0.00s', f: '0.70s', line: 'M80 39 C 130 39, 140 178, 178 178', cy: 39 },
  { top: 128, d: '0.10s', f: '1.05s', line: 'M80 167 C 130 167, 140 178, 178 178', cy: 167 },
  { top: 256, d: '0.20s', f: '1.40s', line: 'M80 295 C 130 295, 140 178, 178 178', cy: 295 },
]

const SPARKS: [number, number][] = [
  [8, 128],
  [44, 104],
  [80, 92],
  [118, 112],
  [152, 134],
  [190, 122],
  [226, 100],
  [262, 88],
  [298, 108],
  [334, 140],
]

/** The scene of the kit: the pieces fly into the finished kit. */
export function KitScene({
  kit,
  fit,
  first = false,
}: {
  kit: SceneKit
  /** The class that sizes the scene on its page: `rs-ks` on the home, `kt-fit` on the kit page. */
  fit: string
  /** The kit's picture opens the page: it is downloaded right away. */
  first?: boolean
}) {
  const pieces = kit.pieces.slice(0, SLOTS.length)
  return (
    <div className={fit}>
      <div className="k-stage">
        <svg className="k-lines" aria-hidden="true" width="200" height="360" viewBox="0 0 200 360">
          {pieces.map((piece, index) => (
            <g key={piece.role + index}>
              <path d={SLOTS[index]!.line} className="k-line" />
              <circle cx="80" cy={SLOTS[index]!.cy} r="3" fill="var(--kit-node)" />
            </g>
          ))}
        </svg>
        {pieces.map((piece, index) => {
          const slot = SLOTS[index]!
          return (
            <span
              key={piece.role + index}
              className="k-slot"
              style={{ '--d': slot.d, '--f': slot.f, top: slot.top } as CSSProperties}
            >
              <Slot size="s-kit" well={pieceWell(piece.role, piece.image, kit.image)} />
              <span className="k-label">{pieceRoleLabel(piece.role)}</span>
            </span>
          )
        })}
        <span className="k-prev">
          <Slot size="s-prev" tone="mg" src={kit.image?.full} alt={kit.name} first={first}>
            <span className="k-sheen" aria-hidden="true" />
          </Slot>
          <span className="k-ring" aria-hidden="true" />
          <span className="k-wave" aria-hidden="true" />
          <span className="k-wave k-wave2" aria-hidden="true" />
          <span className="k-sparks" aria-hidden="true">
            {SPARKS.map(([angle, radius]) => (
              <i
                key={angle}
                style={{ '--a': `${angle}deg`, '--r': `${radius}px` } as CSSProperties}
              />
            ))}
          </span>
          <span className="k-done" aria-hidden="true">
            <CheckIcon width={3.2} />
            Kit completo
          </span>
        </span>
        {pieces.map((piece, index) => (
          <span
            key={piece.role + index}
            className="k-dot"
            aria-hidden="true"
            style={
              {
                '--d': SLOTS[index]!.f,
                offsetPath: `path('${SLOTS[index]!.line}')`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  )
}
