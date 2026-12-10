// The one step over our CSS: see postcss-still-hover.mjs.
import stillHover from './postcss-still-hover.mjs'

const config = { plugins: [stillHover()] }

export default config
