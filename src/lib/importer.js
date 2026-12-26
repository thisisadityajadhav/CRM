import { CONNECTION_VALUES, DEFAULT_SEGMENTS, NEXT_ACTION_VALUES, SOURCE_FIELDS, STATUS_VALUES, uid } from './constants.js'
import { parseDate, today } from './dates.js'
import { companyKey, enrich, safeUrl } from './derive.js'

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')

/** Normalised header text -> lead field. Covers the original tabs, Pharma, the cleaned file and our own export. */
const HEADERS = {
  sno: ['sno', 'srno', 'serialno', 'no', 'slno'],
  company: ['companybrand', 'company', 'companyname', 'brand'],
  sector: ['sector', 'industry'],
  market: ['homemarket'],
  linkedin1: ['firstcontactpersonlinkedinurl', 'linkedin1', 'linkedinsourceurl', 'linkedinurl', 'firstcontactpersonlinkedin', 'firstcontactperson'],
  linkedin2: ['secondcontactpersonlinkedinurl', 'linkedin2', 'secondcontactpersonlinkedin', 'secondcontactperson'],
  contact1: ['firstcontactpersonname', 'contact1', 'executivename', 'contactname'],
  contact2: ['secondcontactpersonname', 'contact2'],
  designation: ['designation', 'roletitle', 'title'],
  mappedRole: ['mappedroleceomarketing', 'mappedrole'],
  notes: ['notes', 'note', 'remarks', 'comments'],
  status: ['status'],
  connection: ['connection'],
  lastActivity: ['lastactivity'],
  nextFollowUp: ['nextfollowup'],
  nextAction: ['nextaction'],
  owner: ['owner', 'assignedto']
}
const FIELD_BY_HEADER = new Map(Object.entries(HEADERS).flatMap(([f, names]) => names.map((n) => [n, f])))
const SKIP_SHEETS = new Set(['dashboard', 'allleads', 'followups', 'appliedfilters', 'tasks', 'people', 'changelog'])

const STATUS_ALIASES = new Map([
  ...STATUS_VALUES.map((s) => [norm(s), s]),
  ['', 'Not contacted'], ['notcontacted', 'Not contacted'], ['notcontact', 'Not contacted'], ['pending', 'Not contacted'],
  ['done', 'Contacted'], ['contact', 'Contacted'],
  ['firstfollowup', STATUS_VALUES[2]], ['1stfollowup', STATUS_VALUES[2]], ['followup1', STATUS_VALUES[2]],
  ['secondfollowup', STATUS_VALUES[3]], ['2ndfollowup', STATUS_VALUES[3]], ['followup2', STATUS_VALUES[3]],
  ['thirdfollowup', STATUS_VALUES[4]], ['3rdfollowup', STATUS_VALUES[4]], ['followup3', STATUS_VALUES[4]],
  ['followups', 'Follow-up'], ['wip', 'In Progress'], ['convert', 'Converted'], ['won', 'Converted'],
  ['notintrested', 'Not Interested'], ['uninterested', 'Not Interested'], ['lost', 'Dead']
])
export const parseStatus = (v) => STATUS_ALIASES.get(norm(v)) ?? null

const pick = (list, v) => list.find((x) => norm(x) === norm(v)) ?? ''

/** The header is the row (within the first 20) naming a company column and the most known fields. */
export function findHeader(rows) {
  let best = null
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const cols = {}
    ;(rows[i] ?? []).forEach((cell, c) => {
      const f = FIELD_BY_HEADER.get(norm(cell?.v))
      if (f && !(f in cols)) cols[f] = c
    })
    const score = Object.keys(cols).length
    if ('company' in cols && score >= 3 && (!best || score > best.score)) best = { row: i, cols, score }
  }
  return best
}

const similar = (a, b) => {
  if (a === b) return true
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  if (s.length >= 12 && l.startsWith(s)) return true
  // One or two typos in a long tab name (for example "Movment" and "Movement").
  if (s.length < 12 || l.length - s.length > 2) return false
  let prev = Array.from({ length: l.length + 1 }, (_, i) => i)
  for (let i = 1; i <= s.length; i++) {
    const cur = [i]
    for (let j = 1; j <= l.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === l[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[l.length] <= 2
}
export function matchSegment(name, segments) {
  const n = norm(name)
  return segments.find((s) => norm(s.name) === n) ?? segments.find((s) => similar(norm(s.name), n)) ?? null
}

const str = (cell) => (cell?.v == null ? '' : cell.v instanceof Date ? cell.v.toISOString().slice(0, 10) : String(cell.v).replace(/\u00a0/g, ' ').trim())

function readRow(cells, cols, ctx) {
  const at = (f) => (f in cols ? cells[cols[f]] : undefined)
  const row = {}
  for (const f of ['company', 'sector', 'market', 'contact1', 'contact2', 'designation', 'mappedRole', 'notes']) if (f in cols) row[f] = str(at(f))
  for (const [link, name] of [['linkedin1', 'contact1'], ['linkedin2', 'contact2']]) {
    if (!(link in cols)) continue
    const cell = at(link), text = str(cell)
    const url = safeUrl(cell?.link) || (/^(https?:|www\.)|linkedin\.com/i.test(text) ? safeUrl(text) || text : '')
    row[link] = url
    // A link column that shows a person's name instead of a web address: keep the name too.
    if (text && !/https?:|www\.|\.com|^(link|linkedin|profile|url|n\/?a|na|-+)$/i.test(text) && !row[name]) row[name] = text
  }
  // A hyperlink placed on the contact's name rather than in the link column.
  for (const [link, name] of [['linkedin1', 'contact1'], ['linkedin2', 'contact2']]) {
    if (!row[link] && at(name)?.link && /^https?:/i.test(at(name).link)) row[link] = safeUrl(at(name).link)
  }
  const meaningful = Object.values(row).some(Boolean)
  if (!meaningful) return null
  if ('sno' in cols) { const n = Number(str(at('sno'))); row.sno = str(at('sno')) !== '' && Number.isFinite(n) ? n : null }
  if ('status' in cols) {
    const raw = str(at('status')), s = parseStatus(raw)
    row.status = s ?? 'Not contacted'
    if (!s) ctx.unknownStatus.set(raw, (ctx.unknownStatus.get(raw) ?? 0) + 1)
  }
  if ('owner' in cols) {
    const raw = str(at('owner'))
    if (!raw || norm(raw) === 'unassigned') row.ownerId = ''
    else {
      const same = (x) => x.name.trim().toLowerCase() === raw.toLowerCase() || (x.email && x.email.toLowerCase() === raw.toLowerCase())
      let p = ctx.people.find(same)
      // A name in the Owner column that is not on the team yet becomes a person.
      if (!p) { p = { id: uid('p'), name: raw, isNew: true }; ctx.people.push(p) }
      row.ownerId = p.id
    }
  }
  // The cleaned file carries calculated columns. Store one only when it differs from what the notes give,
  // so that the value keeps updating by itself when it agrees.
  const extra = {}
  if ('connection' in cols) extra.connectionSet = pick(CONNECTION_VALUES, str(at('connection')))
  if ('lastActivity' in cols) extra.lastActivitySet = parseDate(at('lastActivity')?.v, ctx.dates) ?? ''
  if ('nextFollowUp' in cols) extra.nextFollowUpSet = parseDate(at('nextFollowUp')?.v, ctx.dates) ?? ''
  if ('nextAction' in cols) extra.nextActionSet = pick(NEXT_ACTION_VALUES, str(at('nextAction')))
  if (Object.keys(extra).length) {
    const opts = { now: ctx.dates.now, dateOrder: ctx.dates.order }
    const base = { status: 'Not contacted', ...row }
    const auto = enrich(base, opts)
    if (extra.connectionSet === auto.connection) extra.connectionSet = ''
    if (extra.lastActivitySet === (auto.lastActivity ?? '')) extra.lastActivitySet = ''
    const auto2 = enrich({ ...base, connectionSet: extra.connectionSet, lastActivitySet: extra.lastActivitySet }, opts)
    if (extra.nextFollowUpSet === (auto2.nextFollowUp ?? '') || auto2.nextAction === 'Closed') { if ('nextFollowUpSet' in extra) extra.nextFollowUpSet = '' }
    const auto3 = enrich({ ...base, ...extra, nextActionSet: '' }, opts)
    const timed = ['Scheduled', 'Follow up now']
    // "Scheduled" and "Follow up now" depend on today's date, so a saved copy would go stale.
    if (extra.nextActionSet === auto3.nextAction || timed.includes(extra.nextActionSet)) extra.nextActionSet = ''
    Object.assign(row, extra)
  }
  return row
}

/**
 * Turn raw sheets into rows per segment.
 * @param sheets [{ name, rows: [[{ v, link }]] }]
 */
export function parseWorkbook(sheets, { segments = DEFAULT_SEGMENTS, people = [], order = 'DMY', now = today() } = {}) {
  const out = [], skipped = []
  const known = [...segments]
  people = [...people]
  for (const sh of sheets) {
    if (SKIP_SHEETS.has(norm(sh.name))) { skipped.push({ name: sh.name, reason: 'Summary tab, not needed' }); continue }
    const head = findHeader(sh.rows)
    const match = matchSegment(sh.name, known)
    if (!head) {
      skipped.push({ name: sh.name, reason: sh.rows.some((r) => r?.some((c) => c?.v != null && c.v !== '')) ? 'No recognisable header row' : 'Empty tab', known: !!match })
      continue
    }
    const ctx = { people, dates: { order, now }, unknownStatus: new Map() }
    const rows = []
    let empty = 0
    const headerCompany = norm(sh.rows[head.row][head.cols.company]?.v)
    for (let i = head.row + 1; i < sh.rows.length; i++) {
      const cells = sh.rows[i] ?? []
      const r = readRow(cells, head.cols, ctx)
      if (!r || (r.company && norm(r.company) === headerCompany && FIELD_BY_HEADER.has(norm(r.company)))) { empty++; continue }
      r.row = i + 1
      rows.push(r)
    }
    let segment = match
    if (!segment) {
      segment = { id: uid('seg-'), name: sh.name.trim(), layout: 'mappedRole' in head.cols || 'market' in head.cols ? 'pharma' : 'standard', order: known.length, isNew: true }
      known.push(segment)
    }
    out.push({
      sheet: sh.name, segment, headerRow: head.row + 1, cols: head.cols, lastRow: sh.rows.length, width: Math.max(0, ...sh.rows.slice(head.row).map((r) => r?.length ?? 0)), fields: Object.keys(head.cols), rows, empty,
      companies: new Set(rows.map((r) => companyKey(r.company)).filter(Boolean)).size,
      unknownStatus: [...ctx.unknownStatus]
    })
  }
  return { sheets: out, skipped, people: people.filter((p) => p.isNew) }
}

/* ---------- merge with what is already in the CRM ---------- */

const same = (a, b) => (a ?? '') === (b ?? '')
const link = (u) => String(u ?? '').toLowerCase().replace(/^https?:\/\/(\w+\.)?linkedin/, 'linkedin').replace(/[?#].*$/, '').replace(/\/+$/, '')
const KEYS = [
  { strong: true, of: (r) => r.company && r.linkedin1 && `${companyKey(r.company)}|${norm(r.sector)}|${norm(r.contact1)}|${link(r.linkedin1)}` },
  { strong: true, of: (r) => (r.company || r.contact1) && r.contact1 && `${companyKey(r.company)}|${norm(r.sector)}|${norm(r.contact1)}` },
  { strong: true, of: (r) => r.company && !r.contact1 && !r.linkedin1 && `${companyKey(r.company)}|${norm(r.sector)}` },
  { of: (r) => r.company && r.linkedin1 && `${companyKey(r.company)}|${link(r.linkedin1)}` },
  { of: (r) => r.company && `${companyKey(r.company)}|${norm(r.sector)}` },
  { of: (r) => r.company && r.contact1 && `${companyKey(r.company)}|${norm(r.contact1)}` },
  { of: (r) => r.company && companyKey(r.company) }
]

/** Pair file rows with existing leads, from the most specific key to the loosest. */
function pair(rows, leads) {
  const pairs = new Map()
  let freeRows = [...rows], freeLeads = [...leads]
  // The first pass uses the values as last imported, so renaming a company in the CRM does not break the match.
  for (const view of [(l) => (l.src ? { ...l, ...l.src } : l), (l) => l]) {
    for (const k of KEYS) {
      if (!freeRows.length || !freeLeads.length) return { pairs, freeRows, freeLeads }
      const byKey = new Map()
      for (const l of freeLeads) { const key = k.of(view(l)); if (key) byKey.set(key, [...(byKey.get(key) ?? []), l]) }
      const rowKeys = new Map()
      for (const r of freeRows) { const key = k.of(r); if (key) rowKeys.set(key, (rowKeys.get(key) ?? 0) + 1) }
      const used = new Set(), done = new Set()
      for (const r of freeRows) {
        const key = k.of(r)
        const list = key && byKey.get(key)?.filter((l) => !used.has(l.id))
        if (!list?.length) continue
        if (!k.strong && (list.length > 1 || rowKeys.get(key) > 1)) continue
        const l = (r.sno != null && list.find((x) => (x.src?.sno ?? x.sno) === r.sno)) || list[0]
        used.add(l.id); done.add(r); pairs.set(r, l)
      }
      freeRows = freeRows.filter((r) => !done.has(r))
      freeLeads = freeLeads.filter((l) => !used.has(l.id))
    }
  }
  return { pairs, freeRows, freeLeads }
}

/**
 * Three-way merge: the last imported value (base), your value (mine) and the new file (theirs).
 * Only a field changed on both sides, to different values, is a conflict. Your value wins by default.
 */
export function planImport(parsed, leads, { fileName = '', ts = Date.now() } = {}) {
  const plan = { fileName, add: [], update: [], unchanged: 0, conflicts: [], missing: [], segments: [], people: parsed.people ?? [] }
  for (const sh of parsed.sheets) {
    const segId = sh.segment.id
    const existing = leads.filter((l) => l.segmentId === segId)
    const { pairs, freeRows, freeLeads } = pair(sh.rows, existing)
    const stat = { ...sh, added: 0, updated: 0, unchanged: 0, conflicts: 0, missing: freeLeads.length }
    const fresh = new Set(freeRows)
    sh.rows.forEach((r, i) => {
      const { row, ...values } = r
      if (fresh.has(r)) {
        const src = Object.fromEntries(SOURCE_FIELDS.filter((f) => f in values).map((f) => [f, values[f]]))
        plan.add.push({ id: uid('l'), segmentId: segId, status: 'Not contacted', ownerId: '', ...values, src, row, pos: i, createdAt: ts, updatedAt: null, origin: fileName })
        stat.added++
        return
      }
      const mine = pairs.get(r)
      const patch = {}, src = { ...(mine.src ?? {}) }
      let clash = 0
      for (const f of SOURCE_FIELDS) {
        if (!(f in values)) continue
        const theirs = values[f], base = mine.src?.[f], current = mine[f]
        src[f] = theirs
        if (same(theirs, current)) continue
        if (mine.src && f in mine.src ? same(theirs, base) : same(theirs, '')) continue // the file did not change it
        if ((mine.src && f in mine.src && same(current, base)) || same(current, '')) { patch[f] = theirs; continue }
        clash++
        plan.conflicts.push({ key: `${mine.id}:${f}`, leadId: mine.id, company: mine.company, segmentId: segId, field: f, base: base ?? '', mine: current, theirs, choice: 'mine' })
      }
      const srcChanged = SOURCE_FIELDS.some((f) => !same(src[f], mine.src?.[f])) || mine.pos !== i || mine.row !== row
      if (Object.keys(patch).length || srcChanged || clash) plan.update.push({ id: mine.id, patch, src, row, pos: i })
      if (Object.keys(patch).length) stat.updated++
      else if (!clash) stat.unchanged++
      stat.conflicts += clash
    })
    plan.missing.push(...freeLeads.map((l) => l.id))
    // Their old row now belongs to somebody else, so forget it: writing back must never hit the wrong row.
    for (const l of freeLeads) if (l.row) plan.update.push({ id: l.id, patch: {}, src: l.src, row: null, pos: l.pos })
    plan.unchanged += stat.unchanged
    plan.segments.push(stat)
  }
  plan.updatedCount = plan.update.filter((u) => Object.keys(u.patch).length).length
  return plan
}

/** Apply the chosen side of each conflict and return final lead patches. */
export function resolvePlan(plan) {
  const byLead = new Map(plan.update.map((u) => [u.id, { ...u, patch: { ...u.patch } }]))
  for (const c of plan.conflicts) if (c.choice === 'theirs') byLead.get(c.leadId).patch[c.field] = c.theirs
  return { add: plan.add, update: [...byLead.values()] }
}
