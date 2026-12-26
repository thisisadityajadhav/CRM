/** Writes synthetic workbooks to ./fixtures (git-ignored): empty, partial, small, cleaned and 5,000 rows. */
import { mkdirSync } from 'node:fs'
import ExcelJS from 'exceljs'
import { addSheet, CLEAN, originalWorkbook, rowsFor, STANDARD, TABS } from './fixture-data.mjs'

mkdirSync('fixtures', { recursive: true })
await (await originalWorkbook(320)).xlsx.writeFile('fixtures/leads-320.xlsx')
await (await originalWorkbook(5000, 11)).xlsx.writeFile('fixtures/leads-5000.xlsx')

const empty = new ExcelJS.Workbook()
for (const t of TABS) addSheet(empty, t, [])
await empty.xlsx.writeFile('fixtures/leads-empty.xlsx')

const partial = new ExcelJS.Workbook()
const ws = partial.addWorksheet('Master')
ws.addRow([]); ws.addRow([]); ws.addRow([])
ws.addRow(STANDARD.filter((h) => !/Second|Designation/.test(h)))
ws.addRow([1, 'Solo Bakery', null, null, null, null, null])
ws.addRow([2, null, null, null, null, null, null])
ws.addRow([3, null, 'Fintech', 'https://linkedin.com/in/no-company', 'Ana Prado', 'Messaged 5 Mar 2026', 'contacted'])
ws.addRow([4, 'Odd Status Ltd', 'SaaS', 'not a link', 'Bo Lindh', null, 'Maybe later'])
await partial.xlsx.writeFile('fixtures/leads-partial.xlsx')

const clean = new ExcelJS.Workbook()
for (const s of ['Dashboard', 'All Leads', 'Follow-ups']) clean.addWorksheet(s).addRow(['Company', 'Sector', 'Status'])
for (const t of TABS) {
  const c = clean.addWorksheet(t)
  c.addRow(CLEAN)
  for (const x of rowsFor(t, 20)) c.addRow([x.company, x.sector, x.p1.n, x.hasLi ? { text: 'Open', hyperlink: x.p1.u } : null, x.p2?.n, x.p2?.u, x.role, x.status, null, null, null, null, x.notes])
}
await clean.xlsx.writeFile('fixtures/leads-cleaned.xlsx')
console.log('Synthetic workbooks written to ./fixtures')
