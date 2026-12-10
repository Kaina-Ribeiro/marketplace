// The files of the photos that were not sent yet, by the key of their message. They are in memory and also
// in the browser's database, so a photo that failed is still there after the page is loaded again (a phone
// does that by itself when it runs out of memory). Where the database does not work, memory is enough
// until the page is left.

const STORE = 'photos'
/** A file nobody sent or gave up, because its tab was closed, is deleted after this. */
const KEPT_MS = 24 * 60 * 60_000

type Kept = { file: Blob; since: number }

const inMemory = new Map<string, Blob>()

/** Does something in the database, in a transaction of its own. */
function inDatabase<T>(act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('order-chat', 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE)
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const database = opening.result
      const transaction = database.transaction(STORE, 'readwrite')
      const request = act(transaction.objectStore(STORE))
      transaction.oncomplete = () => {
        database.close()
        resolve(request.result)
      }
      transaction.onabort = () => {
        database.close()
        reject(transaction.error)
      }
    }
  })
}

function deleteOld(store: IDBObjectStore) {
  const reading = store.openCursor()
  reading.onsuccess = () => {
    const entry = reading.result
    if (!entry) return
    if (Date.now() - (entry.value as Kept).since > KEPT_MS) entry.delete()
    entry.continue()
  }
}

export function keepPhoto(key: string, file: Blob) {
  inMemory.set(key, file)
  const kept: Kept = { file, since: Date.now() }
  inDatabase((store) => {
    deleteOld(store)
    return store.put(kept, key)
  }).catch(() => {})
}

export async function findPhoto(key: string): Promise<Blob | null> {
  const file = inMemory.get(key)
  if (file) return file
  const kept = await inDatabase<Kept | undefined>((store) => store.get(key)).catch(() => undefined)
  if (kept) inMemory.set(key, kept.file)
  return kept?.file ?? null
}

export function dropPhoto(key: string) {
  inMemory.delete(key)
  inDatabase((store) => store.delete(key)).catch(() => {})
}
