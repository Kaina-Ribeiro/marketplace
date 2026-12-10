// Hover only while the page is still. With the mouse parked and the page scrolling, every card that passes
// under the pointer gains and loses its hover, and each change draws part of the screen again. This build
// step adds "the page is not scrolling" to every `:hover` rule of ours, so a new rule is covered on its own.
// The mark is `data-scrolling` on <html> (src/features/shell/domain/scrolling.ts). `:where()` keeps the
// specificity, and clicks and focus are untouched. Guarded by src/styles/light-scroll.test.ts.
const STILL = ':not(:where(html[data-scrolling] *))'
const HOVER = /(?<!\\):hover(?![\w-])/
// The condition has to come before a pseudo-element at the end.
const LAST_PSEUDO = /(?:::[\w-]+(?:\([^)]*\))?|:(?:before|after|first-line|first-letter))+$/

/** One selector, without a comma outside parentheses. `:not(:hover)` is "no mouse", as it is while scrolling. */
export function stillHover(/** @type {string} */ selector) {
  if (!HOVER.test(selector) || selector.includes(STILL)) return selector
  if (selector.includes(':not(:hover)'))
    return selector.replaceAll(':not(:hover)', `:not(:hover${STILL})`)
  const end = LAST_PSEUDO.exec(selector)?.[0] ?? ''
  return selector.slice(0, selector.length - end.length) + STILL + end
}

const plugin = () => ({
  postcssPlugin: 'still-hover',
  OnceExit(/** @type {{ walkRules: Function }} */ root) {
    root.walkRules(HOVER, (/** @type {{ selectors: string[] }} */ rule) => {
      rule.selectors = rule.selectors.map(stillHover)
    })
  },
})
plugin.postcss = true
export default plugin
