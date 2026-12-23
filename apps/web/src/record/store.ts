import type { Session } from './session'

/** Keeps sessions in this browser, so a crash or a closed tab loses nothing. */
const STORE = 'sessions'

let database: Promise<IDBDatabase> | null = null

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('Browser storage failed'))
    }
  })

function open() {
  database ??= (() => {
    const request = indexedDB.open('handcast-recordings', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'sessionId' })
    }
    return done(request)
  })()
  return database
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const transaction = (await open()).transaction(STORE, mode)
  const finished = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve()
    }
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('Browser storage failed'))
    }
  })
  const [result] = await Promise.all([done(action(transaction.objectStore(STORE))), finished])
  return result
}

export const saveSession = (session: Session) => run('readwrite', (store) => store.put(session))
export const deleteSession = (id: string) => run('readwrite', (store) => store.delete(id))
export const loadSessions = () =>
  run('readonly', (store) => store.getAll() as IDBRequest<Session[]>)
