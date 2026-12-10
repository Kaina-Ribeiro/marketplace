// The twinkling stars over a small sky: the login and the empty "Minhas compras". Decorative only.

/** Left and top in %, size in px, delay in seconds (Entrar.dc.html, Compras.dc.html). */
const stars = [
  [6, 9, 3, 0],
  [14, 32, 2, 0.37],
  [22, 14, 2, 0.74],
  [31, 6, 3, 1.11],
  [38, 24, 2, 1.48],
  [47, 11, 2, 1.85],
  [58, 7, 3, 2.22],
  [66, 19, 2, 2.59],
  [74, 9, 2, 2.96],
  [82, 28, 3, 0.33],
  [90, 12, 2, 0.7],
  [95, 34, 2, 1.07],
  [9, 52, 2, 1.44],
  [18, 70, 2, 1.81],
  [88, 58, 2, 2.18],
  [93, 74, 3, 2.55],
  [4, 30, 2, 2.92],
  [70, 36, 2, 0.29],
] as const

/** One step of the twinkle (`--ease-12`, half of 4.2 s in 12). They start on it, so they all step together. */
const STEP = 0.175

/** The stars; the sky around them says where they lie. */
export function SkyStars() {
  return stars.map(([left, top, size, delay]) => (
    <span
      key={`${left}-${top}`}
      className="it-star"
      aria-hidden="true"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        width: size,
        height: size,
        animationDelay: `${(Math.round(delay / STEP) * STEP).toFixed(3)}s`,
      }}
    />
  ))
}
