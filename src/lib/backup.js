import { b64, decrypt, encrypt, unb64, unwrapKey } from './crypto.js'
import { COLLECTIONS } from './db.js'

const FORMAT = 'northlead-backup'

/** With a passcode set, the backup is encrypted too and opens with that same passcode. */
export async function makeBackup(data, key, lock) {
  const head = { format: FORMAT, version: 1, createdAt: new Date().toISOString(), encrypted: !!key }
  if (!key) return JSON.stringify({ ...head, data })
  const { iv, ct } = await encrypt(key, data)
  const { id, ...wrapped } = lock
  void id
  return JSON.stringify({ ...head, lock: wrapped, iv: b64(iv), ct: b64(ct) })
}
export function readBackupHead(text) {
  let j
  try { j = JSON.parse(text) } catch { throw new Error('This is not a Northlead backup file.') }
  if (j?.format !== FORMAT) throw new Error('This is not a Northlead backup file.')
  if (j.version > 1) throw new Error('This backup comes from a newer version of Northlead.')
  return j
}
export async function openBackup(j, passcode) {
  let data = j.data
  if (j.encrypted) {
    const key = await unwrapKey(j.lock, passcode ?? '')
    if (!key) return null
    data = await decrypt(key, { iv: unb64(j.iv), ct: unb64(j.ct) })
  }
  const clean = {}
  for (const c of COLLECTIONS) {
    const rows = data?.[c] ?? []
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r.id !== 'string')) throw new Error('This backup file is damaged.')
    clean[c] = rows
  }
  return clean
}
