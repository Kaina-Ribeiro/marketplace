// The store's promises with their green icons (class `it-sure`), under the order summaries.
import { MailIcon } from '@/lib/ui/icons'
import { LineIcon } from '@/lib/ui/LineIcon'

/**
 * The list; `chat` adds the 24 hours to warn, once there is an order. "Nunca pedimos senha" is not here:
 * the login says it one step before, and the chat of the order says it again.
 */
export function Promises({ chat = false }: { chat?: boolean }) {
  return (
    <ul className="it-sure fl-sure">
      <li>
        <LineIcon name="bolt" size={18} />
        Pix aprovado na hora
      </li>
      <li>
        <MailIcon />
        Chega no correio do jogo
      </li>
      {chat ? (
        <li>
          <LineIcon name="clock" size={18} />
          Avise em até 24&nbsp;h pelo chat do pedido
        </li>
      ) : null}
    </ul>
  )
}
