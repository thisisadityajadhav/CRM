/** Excel work happens off the main thread so the interface never freezes on a large file. */
function run(op, payload) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./xlsx.worker.js', import.meta.url), { type: 'module' })
    const end = (fn, v) => { w.terminate(); fn(v) }
    w.onmessage = ({ data }) => (data.error ? end(reject, new Error(data.error)) : end(resolve, data.result))
    w.onerror = (e) => end(reject, new Error(e.message || 'The spreadsheet engine could not start'))
    w.postMessage({ op, payload })
  })
}
export const readWorkbook = (buffer) => run('read', buffer)
export const writeWorkbook = (sheets) => run('write', sheets)
export const updateOriginal = (payload) => run('update', payload)
