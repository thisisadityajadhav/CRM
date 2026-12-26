import { readSheets, writeSheets } from './xlsxCore.js'

self.onmessage = async ({ data }) => {
  try {
    const result = data.op === 'read' ? await readSheets(data.payload) : await writeSheets(data.payload)
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) })
  }
}
