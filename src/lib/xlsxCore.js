import * as ExcelNS from 'exceljs/dist/exceljs.min.js'

const Excel = ExcelNS.default ?? ExcelNS

/** Flatten any ExcelJS cell value to { v, link }. */
function readCell(cell) {
  let v = cell.value, link
  if (v == null) return null
  if (typeof v === 'object' && !(v instanceof Date)) {
    if (v.hyperlink) link = v.hyperlink
    const formula = v.formula ?? v.sharedFormula
    if (formula) {
      const m = /HYPERLINK\(\s*"([^"]+)"/i.exec(formula)
      if (m) link = m[1]
    }
    if (v.richText) v = v.richText.map((t) => t.text).join('')
    else if ('text' in v) v = v.text?.richText ? v.text.richText.map((t) => t.text).join('') : v.text
    else if ('result' in v || formula) v = v.result ?? ''
    else if (v.error) v = ''
    if (v && typeof v === 'object' && !(v instanceof Date)) v = v.error ? '' : v.richText ? v.richText.map((t) => t.text).join('') : ''
  }
  if (!link && cell.hyperlink) link = cell.hyperlink
  if ((v == null || v === '') && !link) return null
  return link ? { v, link } : { v }
}

export async function readSheets(buffer) {
  const wb = new Excel.Workbook()
  await wb.xlsx.load(buffer)
  return wb.worksheets.filter((ws) => ws.state !== 'veryHidden').map((ws) => {
    const rows = []
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const cells = []
      row.eachCell({ includeEmpty: false }, (cell, c) => { if (c <= 60) cells[c - 1] = readCell(cell) })
      rows[n - 1] = cells
    })
    return { name: ws.name, rows: Array.from(rows, (r) => (r ? Array.from(r, (c) => c ?? null) : [])) }
  })
}

export async function writeSheets(sheets) {
  const wb = new Excel.Workbook()
  wb.created = new Date()
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] })
    ws.columns = s.header.map((h, i) => ({ header: h, width: s.widths[i] }))
    ws.getRow(1).eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B2140' } }
      c.alignment = { vertical: 'middle' }
    })
    ws.getRow(1).height = 24
    for (const r of s.rows) {
      const row = ws.addRow(r.map((v, i) => {
        if (v === '' || v == null) return null
        if (s.kinds[i] === 'date' && /^\d{4}-\d\d-\d\d$/.test(v)) return new Date(v + 'T00:00:00Z')
        if (s.kinds[i] === 'link' && /^https?:/i.test(v)) return { text: v, hyperlink: v }
        return v
      }))
      s.kinds.forEach((k, i) => {
        const c = row.getCell(i + 1)
        c.alignment = { vertical: 'top', wrapText: s.header[i] === 'Notes' || s.header[i] === 'Value' }
        if (k === 'date') c.numFmt = 'dd mmm yyyy'
        if (k === 'link' && c.value) c.font = { color: { argb: 'FF4F46E5' }, underline: true }
      })
    }
    if (s.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.header.length } }
  }
  return wb.xlsx.writeBuffer()
}

/**
 * Write CRM changes back into the workbook that was uploaded, leaving everything else as it was.
 * @param edits [{ sheet, headerRow, ownerCol, cells: [{ row, col, v, link }], append: [[{ col, v, link }]] }]
 */
export async function updateWorkbook({ buffer, edits }) {
  const wb = new Excel.Workbook()
  await wb.xlsx.load(buffer)
  const set = (ws, row, col, v, link) => {
    const c = ws.getCell(row, col + 1)
    if (v === '' || v == null) c.value = null
    else if (link && /^https?:/i.test(v)) c.value = { text: v, hyperlink: v }
    else if (/^\d{4}-\d\d-\d\d$/.test(v)) { c.value = new Date(v + 'T00:00:00Z'); if (!c.numFmt || c.numFmt === 'General') c.numFmt = 'dd mmm yyyy' }
    else c.value = v
  }
  for (const e of edits) {
    const ws = wb.getWorksheet(e.sheet)
    if (!ws) continue
    if (e.newOwnerCol) {
      const head = ws.getCell(e.headerRow, e.ownerCol + 1), prev = ws.getCell(e.headerRow, e.ownerCol)
      head.value = 'Owner'
      head.style = { ...prev.style }
      ws.getColumn(e.ownerCol + 1).width = 20
    }
    for (const c of e.cells) set(ws, c.row, c.col, c.v, c.link)
    let row = e.lastRow
    for (const cells of e.append) { row++; for (const c of cells) set(ws, row, c.col, c.v, c.link) }
  }
  return wb.xlsx.writeBuffer()
}
