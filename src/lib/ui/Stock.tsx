// The stock line with its dot (class `stk`): "Em estoque", "Restam 3", "Resta 1".

/** The line of `stockLine()` (features/catalog/domain/card); nothing when sold out. */
export function Stock({ line }: { line: { text: string; low: boolean } | null }) {
  if (!line) return null
  return (
    <span className={`stk ${line.low ? 'low' : 'ok'}`}>
      <i />
      {line.text}
    </span>
  )
}
