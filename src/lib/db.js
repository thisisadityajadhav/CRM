import { decrypt, encrypt } from './crypto.js'

export const COLLECTIONS = ['segments', 'leads', 'people', 'tasks', 'activities', 'views', 'templates', 'log', 'settings', 'files']
const NAME = 'northlead', VERSION = 1
let handle = null

const done = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res()
  tx.onerror = tx.onabort = () => rej(tx.error ?? new Error('The browser refused to save'))
})
/** Queue writes in one transaction. If any of them cannot even be queued, nothing is saved. */
function all(tx, fn) {
  try { fn() } catch (e) { tx.abort(); throw e }
  return done(tx)
}
const ask = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error) })

export function open() {
  handle ??= new Promise((res, rej) => {
    const req = indexedDB.open(NAME, VERSION)
    req.onupgradeneeded = () => {
      for (const c of [...COLLECTIONS, 'meta']) if (!req.result.objectStoreNames.contains(c)) req.result.createObjectStore(c, { keyPath: 'id' })
    }
    req.onsuccess = () => res(req.result)
    req.onerror = () => { handle = null; rej(req.error) }
  })
  return handle
}

/** Records are stored as { id, v } in the clear, or { id, e: { iv, ct } } when a passcode is set. */
const seal = async (key, r) => (key ? { id: r.id, e: await encrypt(key, r) } : { id: r.id, v: r })
const unseal = (key, row) => (row.e ? decrypt(key, row.e) : row.v)

export const getLock = async () => (await ask((await open()).transaction('meta').objectStore('meta').get('lock'))) ?? null

export async function loadAll(key) {
  const tx = (await open()).transaction(COLLECTIONS)
  const raw = await Promise.all(COLLECTIONS.map((c) => ask(tx.objectStore(c).getAll())))
  const out = {}
  for (let i = 0; i < COLLECTIONS.length; i++) out[COLLECTIONS[i]] = await Promise.all(raw[i].map((r) => unseal(key, r)))
  return out
}

/** ops: [{ c, put } | { c, del }]. Everything is encrypted first, then written in one transaction. */
export async function write(ops, key) {
  if (!ops.length) return
  const rows = await Promise.all(ops.map((o) => (o.put ? seal(key, o.put) : null)))
  const db = await open()
  const tx = db.transaction([...new Set(ops.map((o) => o.c))], 'readwrite')
  await all(tx, () => ops.forEach((o, i) => (rows[i] ? tx.objectStore(o.c).put(rows[i]) : tx.objectStore(o.c).delete(o.del))))
}

/** Replace everything, including the lock record, atomically. Used by restore and passcode changes. */
export async function replaceAll(data, key, lock) {
  const rows = await Promise.all(COLLECTIONS.map((c) => Promise.all((data[c] ?? []).map((r) => seal(key, r)))))
  const tx = (await open()).transaction([...COLLECTIONS, 'meta'], 'readwrite')
  await all(tx, () => {
    COLLECTIONS.forEach((c, i) => {
      const s = tx.objectStore(c)
      s.clear()
      for (const r of rows[i]) s.put(r)
    })
    const meta = tx.objectStore('meta')
    if (lock) meta.put({ id: 'lock', ...lock })
    else meta.delete('lock')
  })
}
export async function setLock(lock) {
  const tx = (await open()).transaction('meta', 'readwrite')
  tx.objectStore('meta').put({ id: 'lock', ...lock })
  await done(tx)
}
export async function wipe() {
  const tx = (await open()).transaction([...COLLECTIONS, 'meta'], 'readwrite')
  for (const c of [...COLLECTIONS, 'meta']) tx.objectStore(c).clear()
  await done(tx)
}

/** Display preferences (theme, columns, sidebar) hold no lead data, so they load before unlocking. */
export const getPrefs = async () => (await ask((await open()).transaction('meta').objectStore('meta').get('prefs'))) ?? {}
export async function setPrefs(prefs) {
  const tx = (await open()).transaction('meta', 'readwrite')
  tx.objectStore('meta').put({ ...prefs, id: 'prefs' })
  await done(tx)
}
