import { readSheets, updateWorkbook, writeSheets } from './xlsxCore.js'

self.onmessage = async ({ data }) => {
  const ops = { read: readSheets, write: writeSheets, update: updateWorkbook }
  try {
    const result = await ops[data.op](data.payload)
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) })
  }
}
