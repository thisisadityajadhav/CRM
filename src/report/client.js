/** Reports are laid out in a worker. Only the newest request matters, so an outdated one is dropped. */
let worker = null, pending = null, seq = 0

export function renderReport(input) {
  if (pending) { worker?.terminate(); worker = null; pending.reject(new DOMException('Replaced by a newer report', 'AbortError')); pending = null }
  worker ??= new Worker(new URL('./report.worker.js', import.meta.url), { type: 'module' })
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending = { reject }
    worker.onmessage = ({ data }) => {
      if (data.id !== id) return
      pending = null
      if (data.error) reject(new Error(data.error)); else resolve(data.bytes)
    }
    worker.onerror = (e) => { pending = null; worker = null; reject(new Error(e.message || 'The report engine could not start')) }
    worker.postMessage({ id, input })
  })
}
