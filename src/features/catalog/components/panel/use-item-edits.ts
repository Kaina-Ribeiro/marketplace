'use client'
// What is changed in the bag itself: the price, the stock and "Na loja". Each change is on the screen at once, is
// saved right away, and its message has "Desfazer".
import { useOptimistic, useRef } from 'react'
import { brlInput, formatBRL } from '@/lib/money'
import { useToast } from '@/lib/ui/panel/Toast'
import { useSend } from '@/lib/ui/panel/use-send'
import { parsePrice, parseStock } from '../../domain/item-form'
import type { PanelItem } from '../../server/panel-items'
import { updatePrice, updateShown, updateStock } from '../../server/panel-actions'

type Edit = Pick<PanelItem, 'id'> &
  Partial<Pick<PanelItem, 'priceCents' | 'availableStock' | 'active'>>

/** A stock on its way to the server: the clicks made meanwhile only change what is wanted. */
type Flight = { wanted: number; landed: Promise<{ error: string } | StockChange> }
type StockChange = { after: number; delta: number }

/** Clicks on the stock this close together are one change, with one "Desfazer". */
const RUN_MS = 8_000

const units = (count: number) => count.toLocaleString('pt-BR')

/** The items as they are while the server saves them, and what changes them. */
export function useItemEdits(items: PanelItem[]) {
  const toast = useToast()
  const { problem, pending, send } = useSend({ together: true })
  const [shown, showNow] = useOptimistic(items, (list, edit: Edit) =>
    list.map((item) => (item.id === edit.id ? { ...item, ...edit } : item)),
  )
  const flights = useRef(new Map<number, Flight>())
  const run = useRef<{ id: number; delta: number; until: number } | null>(null)

  /** Sends the stock until the server has the last one that was wanted. */
  async function fly(id: number, from: number, flight: Flight): Promise<Awaited<Flight['landed']>> {
    try {
      let [seen, after, delta] = [from, from, 0]
      while (seen !== flight.wanted) {
        const next = flight.wanted
        const answer = await updateStock(id, seen, String(next))
        if ('error' in answer) return answer
        delta += answer.after - answer.before
        after = answer.after
        seen = next
      }
      return { after, delta }
    } finally {
      flights.current.delete(id)
    }
  }

  function sendStock(
    id: number,
    seen: number,
    wanted: number,
    done: (change: StockChange) => void,
  ) {
    const going = flights.current.get(id)
    send(
      () => {
        showNow({ id, availableStock: wanted })
        if (going) {
          going.wanted = wanted
          return going.landed
        }
        const flight = { wanted } as Flight
        flights.current.set(id, flight)
        flight.landed = fly(id, seen, flight)
        return flight.landed
      },
      (answer) => {
        // The one that started the flight says it, once.
        if (going) return
        if ('error' in answer) toast({ text: answer.error })
        else done(answer)
      },
    )
  }

  /** One more, one less, or the number typed; `seen` is the stock on the screen. */
  function changeStock(item: PanelItem, wanted: number) {
    if (wanted === item.availableStock) return
    sendStock(item.id, item.availableStock, wanted, ({ after, delta }) => {
      const last = run.current
      const same = last && last.id === item.id && Date.now() < last.until
      const sum = delta + (same ? last.delta : 0)
      run.current = sum === 0 ? null : { id: item.id, delta: sum, until: Date.now() + RUN_MS }
      if (sum === 0) return toast(null)
      // Not the number of before the first click: what was sold in between stays sold.
      const before = Math.max(0, after - sum)
      const what = `stoque de ${units(before)} para ${units(after)}.`
      toast({
        text: `${item.name}: e${what}`,
        short: `E${what}`,
        undo: () => {
          run.current = null
          sendStock(item.id, after, before, () => {})
        },
      })
    })
  }

  return {
    items: shown,
    problem,
    pending,
    changeStock,
    /** The stock typed in the parchment. */
    typeStock(item: PanelItem, typed: string) {
      const stock = parseStock(typed)
      if ('error' in stock) toast({ text: stock.error })
      else changeStock(item, stock.value)
    },
    /** The price typed in the parchment. */
    typePrice(item: PanelItem, typed: string) {
      const price = parsePrice(typed)
      if ('error' in price) return toast({ text: price.error })
      if (price.value === item.priceCents) return
      const set = (cents: number, done: (change: { before: number; after: number }) => void) =>
        send(
          () => {
            showNow({ id: item.id, priceCents: cents })
            return updatePrice(item.id, brlInput(cents))
          },
          (answer) => ('error' in answer ? toast({ text: answer.error }) : done(answer)),
        )
      set(price.value, ({ before, after }) => {
        if (before === after) return
        const what = `reço de ${formatBRL(before)} para ${formatBRL(after)}.`
        toast({
          text: `${item.name}: p${what}`,
          short: `P${what}`,
          undo: () => set(before, () => {}),
        })
      })
    },
    /** The switch "Na loja". */
    changeShown(item: PanelItem, active: boolean) {
      const set = (next: boolean, done: () => void) =>
        send(() => {
          showNow({ id: item.id, active: next })
          return updateShown(item.id, next)
        }, done)
      set(active, () => {
        toast({
          text: `${item.name} ${active ? 'voltou para a loja.' : 'saiu da loja.'}`,
          short: active ? 'Voltou para a loja.' : 'Saiu da loja.',
          undo: () => set(!active, () => {}),
        })
      })
    },
  }
}
