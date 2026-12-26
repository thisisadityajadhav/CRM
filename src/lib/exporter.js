import { COLUMN_BY_KEY } from './columns.js'
import { safeUrl } from './derive.js'
import { fmtDateTime } from './dates.js'

const tabName = (name, used) => {
  const base = (name || 'Leads').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)
  let n = base, i = 2
  while (used.has(n.toLowerCase())) n = `${base.slice(0, 27)} (${i++})`
  used.add(n.toLowerCase())
  return n
}

/** Build plain sheet descriptions: one per segment, optional tasks, then the applied filters. */
export function buildSheets({ leads, columns, ctx, scope, applied = [], tasks = null, now = Date.now() }) {
  const used = new Set(['applied filters', 'tasks'])
  const cols = columns.map((k) => COLUMN_BY_KEY[k])
  const groups = new Map()
  for (const l of leads) {
    if (!groups.has(l.segmentId)) groups.set(l.segmentId, [])
    groups.get(l.segmentId).push(l)
  }
  const sheets = [...groups].sort((a, b) => (ctx.segments.get(a[0])?.order ?? 99) - (ctx.segments.get(b[0])?.order ?? 99)).map(([id, rows]) => ({
    name: tabName(ctx.segments.get(id)?.name, used),
    header: cols.map((c) => c.label),
    widths: cols.map((c) => Math.min(60, Math.max(10, Math.round(c.width / 7)))),
    kinds: cols.map((c) => (c.date ? 'date' : c.link ? 'link' : 'text')),
    rows: rows.map((l) => cols.map((c) => (c.link ? safeUrl(c.value(l, ctx)) || c.value(l, ctx) : c.value(l, ctx))))
  }))
  if (tasks) {
    const byId = new Map(leads.map((l) => [l.id, l]))
    sheets.push({
      name: 'Tasks', header: ['Task', 'Owner', 'Due', 'Priority', 'Done', 'Lead', 'Details'], widths: [40, 20, 14, 12, 10, 30, 50],
      kinds: ['text', 'text', 'date', 'text', 'text', 'text', 'text'],
      rows: tasks.map((t) => [t.title, ctx.people.get(t.ownerId)?.name ?? '', t.due ?? '', t.priority, t.done ? 'Yes' : 'No', byId.get(t.leadId)?.company ?? '', t.detail ?? ''])
    })
  }
  sheets.push({
    name: 'Applied filters', header: ['Item', 'Value'], widths: [26, 90], kinds: ['text', 'text'],
    rows: [
      ['Exported', fmtDateTime(now)], ['Scope', scope], ['Leads exported', leads.length],
      ['Unique companies', new Set(leads.map((l) => l.companyKey).filter(Boolean)).size],
      ...(applied.length ? applied.map((a, i) => [`Filter ${i + 1}`, a]) : [['Filters', 'None']])
    ]
  })
  return sheets
}

/** Text that starts with = + - @ could run as a formula when a CSV is opened, so it is neutralised. */
const csvCell = (v) => {
  let s = v == null ? '' : String(v)
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCSV = (sheet) => '\ufeff' + [sheet.header, ...sheet.rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
