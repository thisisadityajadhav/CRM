import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import * as db from '../lib/db.js'
import { newDataKey, unwrapKey, wrapKey } from '../lib/crypto.js'

export const IDLE_MS = 10 * 60 * 1000

export class ReadOnlyError extends Error {
  constructor() { super('Switch to Edit mode to make changes.'); this.name = 'ReadOnlyError' }
}

/**
 * Who may do what, right now. The app opens in Read only; every store action that changes or
 * exports anything calls assertEdit() first, so hidden buttons are never the only protection.
 */
export const useSession = defineStore('session', () => {
  const phase = ref('loading') // loading | locked | ready | error
  const error = ref('')
  const mode = ref('read')
  const lock = shallowRef(null)
  const key = shallowRef(null)
  const lastActive = ref(Date.now())
  const askEdit = ref(null) // pending passcode prompt: { resolve }
  const idleNotice = ref(0)
  let timer = null

  const editing = () => mode.value === 'edit'
  function assertEdit() {
    // Checked against the clock as well: a sleeping laptop does not run timers.
    if (editing() && Date.now() - lastActive.value > IDLE_MS) expire()
    if (!editing()) throw new ReadOnlyError()
  }

  async function init() {
    lock.value = await db.getLock()
    phase.value = lock.value ? 'locked' : 'ready'
    return !lock.value
  }
  async function unlock(passcode) {
    const k = await unwrapKey(lock.value, passcode)
    if (!k) return false
    key.value = k
    return true
  }
  const checkPasscode = async (passcode) => !lock.value || !!(await unwrapKey(lock.value, passcode))

  function start() {
    mode.value = 'edit'
    touch()
    clearInterval(timer)
    timer = setInterval(() => { if (Date.now() - lastActive.value > IDLE_MS) expire() }, 5000)
  }
  /** Resolves true once in Edit mode, false when the person cancels. */
  function requestEdit() {
    if (editing()) return Promise.resolve(true)
    if (!lock.value) { start(); return Promise.resolve(true) }
    askEdit.value?.resolve(false)
    return new Promise((resolve) => { askEdit.value = { resolve } })
  }
  async function confirmEdit(passcode) {
    if (!(await checkPasscode(passcode))) return false
    const p = askEdit.value
    askEdit.value = null
    start()
    p?.resolve(true)
    return true
  }
  function cancelEdit() { askEdit.value?.resolve(false); askEdit.value = null }
  function exitEdit() {
    // Let a field that is being typed in save itself before the door closes.
    if (typeof document !== 'undefined') document.activeElement?.blur?.()
    mode.value = 'read'
    clearInterval(timer)
  }
  function expire() { mode.value = 'read'; clearInterval(timer); idleNotice.value++ }
  function touch() { lastActive.value = Date.now() }
  /** Real input only extends a session that has not already run out. */
  function activity() {
    if (!editing()) return
    if (Date.now() - lastActive.value > IDLE_MS) expire()
    else if (Date.now() - lastActive.value > 1000) touch()
  }

  /** Set, change or remove the passcode. `snapshot` returns the full plain data set. */
  async function setPasscode(passcode, snapshot) {
    assertEdit()
    const k = key.value ?? await newDataKey()
    const wrapped = await wrapKey(k, passcode)
    if (key.value) await db.setLock(wrapped)
    else await db.replaceAll(snapshot(), k, wrapped)
    key.value = k
    lock.value = wrapped
  }
  async function removePasscode(snapshot) {
    assertEdit()
    await db.replaceAll(snapshot(), null, null)
    key.value = null
    lock.value = null
  }

  return { phase, error, mode, lock, key, lastActive, askEdit, idleNotice, assertEdit, init, unlock, checkPasscode, requestEdit, confirmEdit, cancelEdit, exitEdit, activity, touch, setPasscode, removePasscode }
})
