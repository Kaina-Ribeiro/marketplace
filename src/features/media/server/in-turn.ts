import 'server-only'

// One picture opened at a time, whoever sent it and wherever it goes: a big one takes 200 MB of memory
// while it is open.
let line: Promise<unknown> = Promise.resolve()

/** Runs `render` when the ones before it are done, and answers what it answers. */
export function inTurn<T>(render: () => Promise<T>): Promise<T> {
  const mine = line.then(render)
  line = mine.catch(() => {})
  return mine
}
