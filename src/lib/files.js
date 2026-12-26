/** Hand a file to the browser. Callers must already have passed session.assertEdit(). */
export function saveBlob(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' ')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
export function saveDataUrl(url, name) {
  const [head, body] = url.split(',')
  saveBlob(new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: head.match(/:(.*?);/)[1] }), name)
}
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
/**
 * Save over a file the person picks, where the browser allows it (Chrome, Edge); download elsewhere.
 * Returns 'saved', 'downloaded' or 'cancelled'.
 */
export async function saveAs(makeBlob, name) {
  if (!window.showSaveFilePicker) { saveBlob(await makeBlob(), name); return 'downloaded' }
  let handle
  try {
    handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Excel workbook', accept: { [XLSX]: ['.xlsx'] } }] })
  } catch (e) {
    if (e.name === 'AbortError') return 'cancelled'
    saveBlob(await makeBlob(), name)
    return 'downloaded'
  }
  const blob = await makeBlob()
  const w = await handle.createWritable()
  await w.write(blob)
  await w.close()
  return 'saved'
}
