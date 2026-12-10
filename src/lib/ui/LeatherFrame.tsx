// The leather frame with its four rivets, drawn over any `kwin` window (kit.css): the home's kit
// window, the item and kit stages and the catalog's categories.

/** Put it as the last child of a `kwin` element. */
export function LeatherFrame() {
  return (
    <>
      <span className="k-fr k-band" aria-hidden="true" />
      <span className="k-fr k-eo" aria-hidden="true" />
      <span className="k-fr k-ei" aria-hidden="true" />
      <span className="k-fr k-rv k-rv-tl" aria-hidden="true" />
      <span className="k-fr k-rv k-rv-tr" aria-hidden="true" />
      <span className="k-fr k-rv k-rv-bl" aria-hidden="true" />
      <span className="k-fr k-rv k-rv-br" aria-hidden="true" />
    </>
  )
}
