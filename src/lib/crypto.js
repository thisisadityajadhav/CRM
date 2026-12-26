/*
 * A random data key encrypts every record (AES-GCM, fresh IV each time).
 * That key is itself wrapped by a key derived from the passcode (PBKDF2-SHA-256),
 * so the passcode is never stored and changing it does not re-encrypt the data.
 */
const ITERATIONS = 600_000
const enc = new TextEncoder(), dec = new TextDecoder()
const rand = (n) => crypto.getRandomValues(new Uint8Array(n))

export const b64 = (buf) => {
  const a = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000))
  return btoa(s)
}
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function kek(passcode, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passcode.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey'])
}
export const newDataKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

/** Wrap the data key with a passcode. The result is safe to store or put in a backup file. */
export async function wrapKey(dataKey, passcode) {
  const salt = rand(16), iv = rand(12)
  const wrapped = await crypto.subtle.wrapKey('raw', dataKey, await kek(passcode, salt, ITERATIONS), { name: 'AES-GCM', iv })
  return { v: 1, iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), key: b64(wrapped) }
}
/** Returns the data key, or null when the passcode is wrong. */
export async function unwrapKey(lock, passcode) {
  try {
    return await crypto.subtle.unwrapKey('raw', unb64(lock.key), await kek(passcode, unb64(lock.salt), lock.iterations), { name: 'AES-GCM', iv: unb64(lock.iv) }, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
  } catch {
    return null
  }
}
export async function encrypt(key, value) {
  const iv = rand(12)
  return { iv, ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))) }
}
export async function decrypt(key, { iv, ct }) {
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)))
}
