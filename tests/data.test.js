import { beforeAll, describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { CLEAN, originalWorkbook, STANDARD, TABS, rowsFor, addSheet } from '../scripts/fixture-data.mjs'
import { readSheets, updateWorkbook, writeSheets } from '../src/lib/xlsxCore.js'
import { parseWorkbook, planImport, resolvePlan } from '../src/lib/importer.js'
import { DEFAULT_SEGMENTS } from '../src/lib/constants.js'
import { enrich } from '../src/lib/derive.js'
import { applyFilter, compile, emptyFilter, facetCounts, newRule } from '../src/lib/filter.js'
import { countBy, DIMS, DRILL_BY, matchConds, uniqueCompanies } from '../src/lib/dims.js'
import { funnel, heatmap, insights, kpis, segmentComparison, statusRows } from '../src/lib/metrics.js'
import { buildSheets, planSheetUpdate, toCSV } from '../src/lib/exporter.js'
import { COLUMNS } from '../src/lib/columns.js'
import { qualityChecks } from '../src/lib/quality.js'

const load = async (wb) => readSheets(await wb.xlsx.writeBuffer())
const people = [{ id: 'p1', name: 'Asha Rao', color: '#4f46e5', active: true }, { id: 'p2', name: 'Ben Ode', color: '#0e8f8a', active: true }]
const ctx = { people: new Map(people.map((p) => [p.id, p])), segments: new Map(DEFAULT_SEGMENTS.map((s) => [s.id, s])) }
const book = async (sheets) => { const wb = new ExcelJS.Workbook(); for (const [n, rows] of sheets) { const ws = wb.addWorksheet(n); rows.forEach((r) => ws.addRow(r)) } return load(wb) }
const master = (rows) => [['Master', [[], [], [], STANDARD, ...rows]]]
/** What the data store does with a plan. */
const commit = (leads, plan) => {
  const { add, update } = resolvePlan(plan)
  const m = new Map(leads.map((l) => [l.id, l]))
  for (const u of update) m.set(u.id, { ...m.get(u.id), ...u.patch, src: u.src, row: u.row, pos: u.pos })
  for (const a of add) m.set(a.id, a)
  return [...m.values()]
}

let leads, raw, ms
beforeAll(async () => {
  const sheets = await load(await originalWorkbook(5000, 11))
  const t = performance.now()
  const plan = planImport(parseWorkbook(sheets), [])
  raw = plan.add.map((l, i) => ({ ...l, ownerId: ['p1', 'p2', ''][i % 3] }))
  leads = raw.map((l) => enrich(l))
  ms = performance.now() - t
})

describe('import', () => {
  it('reads 5,000 rows into five segments, quickly', () => {
    expect(leads).toHaveLength(5000)
    expect(new Set(leads.map((l) => l.segmentId)).size).toBe(5)
    expect(uniqueCompanies(leads)).toBeLessThan(5000)
    expect(leads.some((l) => l.linkedin2.includes('linkedin.com'))).toBe(true)
    expect(ms).toBeLessThan(3000)
  })
  it('maps Pharma Done to Contacted and blank to Not contacted', () => {
    const p = leads.filter((l) => l.segmentId === 'pharma')
    expect(new Set(p.map((l) => l.status))).toEqual(new Set(['Contacted', 'Not contacted']))
    expect(p[0].market).toBe('India')
  })
  it('handles empty and partial files', async () => {
    const wb = new ExcelJS.Workbook(); TABS.forEach((t) => addSheet(wb, t, []))
    const p = parseWorkbook(await load(wb))
    expect(p.sheets.map((s) => s.rows.length)).toEqual([0, 0, 0, 0, 0])
    const q = parseWorkbook(await book(master([[1, 'Solo'], [2], [3, null, 'Fintech', 'https://linkedin.com/in/a', null, 'Ana'], [4, 'Odd', 'SaaS', null, null, null, null, null, null, 'Maybe']])))
    expect(q.sheets[0].rows).toHaveLength(3)
    expect(q.sheets[0].unknownStatus).toEqual([['Maybe', 1]])
    expect(parseWorkbook(await book([['Sheet1', []]])).skipped[0].reason).toBe('Empty tab')
  })
  it('accepts the cleaned version and skips its summary tabs', async () => {
    const s = await book([['Dashboard', [CLEAN, ['x']]], ['All Leads', [CLEAN, ['x']]], ['Follow-ups', [CLEAN, ['x']]],
      ['Master', [CLEAN, ['Acme', 'SaaS', 'Ann', 'https://linkedin.com/in/ann', '', '', 'CEO', 'Contacted', 'Accepted', new Date('2026-01-05T00:00:00Z'), new Date('2026-01-07T00:00:00Z'), 'Follow up now', '']]]])
    const p = parseWorkbook(s, { now: '2026-02-01' })
    expect(p.sheets).toHaveLength(1)
    expect(p.skipped).toHaveLength(3)
    const l = enrich(planImport(p, []).add[0], { now: '2026-02-01' })
    expect([l.connection, l.lastActivity, l.nextFollowUp, l.nextAction]).toEqual(['Accepted', '2026-01-05', '2026-01-07', 'Follow up now'])
    expect(l.nextFollowUpSet).toBe('') // matches the rule, so it keeps recalculating
  })
  it('matches a tab name with a corrected typo', async () => {
    const s = await book([['Leadership Movement Tracker', [STANDARD, [1, 'A', 'B', null, null, 'C']]]])
    expect(parseWorkbook(s).sheets[0].segment.id).toBe('leadership-movment-tracker')
  })
})

describe('re-import', () => {
  const v1 = [[1, 'Acme', 'SaaS', 'https://linkedin.com/in/ann', null, 'Ann', null, 'CEO', 'Request sent 1 Mar 2026', 'Contacted'], [2, 'Beta', 'Bank', null, null, 'Bob'], [3, 'Acme', 'Retail', null, null, 'Cy'], [4, 'Gone', 'Retail', null, null, 'Di']]
  const first = async () => commit([], planImport(parseWorkbook(await book(master(v1))), []))
  it('is a no-op for the same file', async () => {
    const l = await first()
    const p = planImport(parseWorkbook(await book(master(v1))), l)
    expect([p.add.length, p.updatedCount, p.unchanged, p.conflicts.length, p.missing.length]).toEqual([0, 0, 4, 0, 0])
  })
  it('keeps edits and owners, takes file changes, and reports real conflicts only', async () => {
    let l = (await first()).map((x) => (x.company === 'Acme' && x.sector === 'SaaS' ? { ...x, status: 'In Progress', designation: 'Founder', ownerId: 'p1' } : x.company === 'Beta' ? { ...x, company: 'Beta Bank' } : x))
    const v2 = [[1, 'Acme', 'SaaS', 'https://linkedin.com/in/ann', null, 'Ann', null, 'Chair', 'Request sent 1 Mar 2026. Accepted 3 Mar 2026', 'Contacted'], [2, 'Beta', 'Bank', 'https://linkedin.com/in/bob', null, 'Bob'], [3, 'Acme', 'Retail', null, null, 'Cy'], [5, 'New', 'Retail', null, null, 'Ed']]
    const p = planImport(parseWorkbook(await book(master(v2))), l)
    expect(p.conflicts.map((c) => [c.field, c.mine, c.theirs])).toEqual([['designation', 'Founder', 'Chair']])
    expect(p.add.map((a) => a.company)).toEqual(['New'])
    expect(p.missing).toHaveLength(1)
    l = commit(l, p)
    const acme = l.find((x) => x.sector === 'SaaS'), beta = l.find((x) => x.sector === 'Bank')
    expect([acme.status, acme.ownerId, acme.designation]).toEqual(['In Progress', 'p1', 'Founder'])
    expect(acme.notes).toContain('Accepted')
    expect([beta.company, beta.linkedin1]).toEqual(['Beta Bank', 'https://linkedin.com/in/bob'])
    expect(planImport(parseWorkbook(await book(master(v2))), l).conflicts).toHaveLength(0)
    p.conflicts[0].choice = 'theirs'
    expect(resolvePlan(p).update.find((u) => u.id === acme.id).patch.designation).toBe('Chair')
  })
  it('re-imports 5,000 rows with nothing lost', async () => {
    const p = planImport(parseWorkbook(await load(await originalWorkbook(5000, 11))), raw)
    expect([p.add.length, p.conflicts.length, p.missing.length, p.unchanged]).toEqual([0, 0, 0, 5000])
  })
  it('writes owners and edits back into the uploaded workbook, and nothing else', async () => {
    const wb = await originalWorkbook(60); wb.addWorksheet('My own notes').addRow(['leave me alone'])
    const buffer = await wb.xlsx.writeBuffer()
    const parsed = parseWorkbook(await readSheets(buffer))
    let l = planImport(parsed, []).add.map((x) => ({ ...x, origin: 'f.xlsx' }))
    const target = l.find((x) => x.segmentId === 'master'), ph = l.find((x) => x.segmentId === 'pharma' && x.status === 'Not contacted')
    l = l.map((x) => (x.id === target.id ? { ...x, ownerId: 'p1', status: 'Converted', notes: 'Edited' } : x.id === ph.id ? { ...x, ownerId: 'p2', status: 'Contacted' } : x))
    l.push({ id: 'n', segmentId: 'master', company: 'Added Co', status: 'Contacted', ownerId: 'p2', origin: '' })
    const file = { sheets: parsed.sheets.map((s) => ({ name: s.sheet, segmentId: s.segment.id, layout: s.segment.layout, headerRow: s.headerRow, cols: s.cols, lastRow: s.lastRow, width: s.width })) }
    const { edits, changed } = planSheetUpdate({ file, leads: l.map((x) => enrich(x)), ctx })
    expect(changed).toBe(3)
    const out = await readSheets(await updateWorkbook({ buffer, edits }))
    expect(out.find((s) => s.name === 'My own notes').rows[0][0].v).toBe('leave me alone')
    const m = out.find((s) => s.name === 'Master').rows
    expect(m[3][10].v).toBe('Owner')
    expect([m[target.row - 1][8].v, m[target.row - 1][9].v, m[target.row - 1][10].v]).toEqual(['Edited', 'Converted', 'Asha Rao'])
    expect(m.at(-1)[1].v).toBe('Added Co')
    expect(out.find((s) => s.name === 'Pharma').rows[ph.row - 1][7].v).toBe('Done')
    // Uploading the updated sheet again changes nothing.
    const again = planImport(parseWorkbook(out, { people }), l)
    expect([again.add.length, again.conflicts.length, again.updatedCount]).toEqual([0, 0, 0])
  })
  it('turns new names in an Owner column into people, once each', async () => {
    const s = await book([['Master', [[...STANDARD, 'Owner'], [1, 'A', '', '', '', 'x', '', '', '', '', 'Ravi'], [2, 'B', '', '', '', 'y', '', '', '', '', 'ravi'], [3, 'C', '', '', '', 'z', '', '', '', '', 'Asha Rao'], [4, 'D', '', '', '', 'w']]]])
    const p = planImport(parseWorkbook(s, { people }), [])
    expect(p.people.map((x) => x.name)).toEqual(['Ravi'])
    expect(p.add.map((a) => a.ownerId)).toEqual([p.people[0].id, p.people[0].id, 'p1', ''])
  })
  it('round-trips through our own export', async () => {
    const some = leads.filter((_, i) => i % 25 === 0)
    const buf = await writeSheets(buildSheets({ leads: some, columns: COLUMNS.map((c) => c.key), ctx, scope: 'Test', applied: ['Status: Contacted'] }))
    const sheets = await readSheets(buf)
    expect(sheets.at(-1).name).toBe('Applied filters')
    const p = planImport(parseWorkbook(sheets, { people }), some.map((l) => raw.find((r) => r.id === l.id)))
    expect([p.add.length, p.conflicts.length, p.updatedCount]).toEqual([0, 0, 0])
  })
})

describe('counts always match the records', () => {
  it('for every bucket of every dimension', () => {
    for (const dim of [...DRILL_BY, 'stage', 'signal', 'market']) {
      for (const row of countBy(leads, dim, ctx).slice(0, 60)) {
        expect(leads.filter((l) => matchConds(l, [{ dim, value: row.value }])), `${dim}=${row.value}`).toHaveLength(row.count)
      }
    }
  })
  it('for KPIs, the funnel, statuses, segments and insights', () => {
    for (const x of [...kpis(leads).map((k) => [k.conds, k.value]), ...funnel(leads).map((s) => [s.conds, s.count]), ...statusRows(leads).map((s) => [s.conds, s.count])]) {
      expect(leads.filter((l) => matchConds(l, x[0]))).toHaveLength(x[1])
    }
    expect(statusRows(leads).reduce((n, r) => n + r.count, 0)).toBe(5000)
    const f = funnel(leads).map((s) => s.count)
    expect([...f].sort((a, b) => b - a)).toEqual(f)
    expect(segmentComparison(leads, ctx).reduce((n, s) => n + s.count, 0)).toBe(5000)
    for (const [d, n] of heatmap(leads).data) expect(leads.filter((l) => matchConds(l, [{ dim: 'day', value: d }]))).toHaveLength(n)
    for (const c of qualityChecks(leads)) expect(c.ids).toHaveLength(c.count)
    const texts = insights(leads, ctx, { people })
    expect(texts.length).toBeGreaterThan(5)
    for (const t of texts) expect(t.text).not.toMatch(/undefined|NaN/)
    expect(insights([], ctx)).toEqual([])
  })
})

describe('filters', () => {
  it('shows counts that equal the result of picking the option', () => {
    const f = emptyFilter()
    f.facets = { segment: { in: ['master', 'pharma'], ex: [] }, status: { in: [], ex: ['Dead'] } }
    f.q = 'a'
    const path = [{ label: 'x', conds: [{ dim: 'stage', value: 'Reachable' }] }]
    const c = facetCounts(leads, f, path)
    for (const v of ['p1', '']) expect(applyFilter(leads, { ...f, facets: { ...f.facets, owner: { in: [v] } } }, path)).toHaveLength(c.owner.get(v) ?? 0)
    for (const v of ['pharma', 'startup-who-got-funding']) expect(applyFilter(leads, { ...f, facets: { ...f.facets, segment: { in: [v] } } }, path)).toHaveLength(c.segment.get(v) ?? 0)
  })
  it('nests AND/OR and ignores unfinished rules', () => {
    const f = emptyFilter()
    f.advanced = { op: 'or', rules: [{ ...newRule('status'), op: 'in', a: ['Converted'] }, { id: 'g', op: 'and', rules: [{ ...newRule('company'), op: 'contains', a: 'bank' }, { ...newRule('linkedin'), op: 'empty' }] }, newRule('notes')] }
    const want = leads.filter((l) => l.status === 'Converted' || (l.company.toLowerCase().includes('bank') && !l.linkedin1 && !l.linkedin2))
    expect(applyFilter(leads, f)).toHaveLength(want.length)
    f.advanced = { op: 'and', rules: [newRule()] }
    expect(compile(f)).toHaveLength(0)
  })
  it('has a label for every dimension', () => { for (const d of Object.values(DIMS)) expect(d.label).toBeTruthy() })
})

it('neutralises formulas in CSV', () => expect(toCSV({ header: ['a'], rows: [['=1+1'], ['x,"y"'], [-3]] })).toBe('\ufeffa\r\n\'=1+1\r\n"x,""y"""\r\n-3'))
void rowsFor
