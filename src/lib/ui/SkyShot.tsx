// The shot of the store's mark, over a small sky: a dotted arc and where it lands. Decorative only.
import { SkyStars } from './SkyStars'

/** The arc of the home's hero, for an empty stretch of sky (the login without an item). */
export function SkyShot({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 190" aria-hidden="true">
      <path d="M44 168 Q 168 -70 340 92" className="sk-dash" />
      <circle cx="44" cy="168" r="7" className="sk-ball" />
      <circle cx="344" cy="97" r="17" className="sk-ring" />
      <circle cx="344" cy="97" r="4.5" className="sk-ball" />
    </svg>
  )
}

/**
 * The sky over the card of a page that has nothing to show: the shot missed and left a crater on the
 * hill. The front hill has the card's colour, so the card is the ground.
 */
export function SkyMiss() {
  return (
    <div className="sk-miss">
      <SkyStars />
      <svg viewBox="0 0 1160 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path
          d="M0 216 C120 176 250 196 372 214 C500 232 610 190 742 196 C880 202 1010 226 1160 190 V300 H0Z"
          className="sk-hill"
        />
        <path d="M414 236 Q 520 -62 712 246" className="sk-dash" />
        <path
          d="M0 262 C110 232 230 226 344 240 C440 252 560 262 682 254 A32 24 0 0 0 744 252 C860 240 1010 236 1160 258 V300 H0Z"
          className="sk-ground"
        />
        <circle cx="414" cy="238" r="7" className="sk-ball" />
        <circle cx="713" cy="262" r="6" className="sk-ball" />
      </svg>
    </div>
  )
}
