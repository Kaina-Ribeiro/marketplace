/** The orange number of orders that wait to be sent, beside "Painel" and "Pedidos"; nothing at zero. */
export function ToSend({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="pn-n">
      {count}
      <span className="sr-only"> para enviar</span>
    </span>
  )
}
