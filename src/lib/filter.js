import { DIMS, dimText, hasValue, matchConds } from './dims.js'
import { addDays, addMonths, endOfMonth, fmtDate, isISO, startOfMonth, startOfWeek, today } from './dates.js'
import { uid } from './constants.js'

/* ---------- shape ---------- */

export const FACETS = ['segment', 'owner', 'sector', 'status', 'connection', 'nextAction', 'roleGroup', 'country', 'market', 'stage', 'signal']

export const emptyFilter = () => ({
  q: '',
  facets: {},                                   // { sector: { in: [], ex: [] } }
  hasLinkedIn: '',                              // '' | 'yes' | 'no'
  date: { field: 'lastActivity', op: '', a: '', b: '' },
  advanced: { op: 'and', rules: [] }
})
export const clone = (o) => JSON.parse(JSON.stringify(o))

/* ---------- rule builder fields ---------- */

const text = (label, get) => ({ label, type: 'text', get })
const dim = (key) => ({ label: DIMS[key].label, type: 'dim', dim: key, get: DIMS[key].get })
const date = (label, get) => ({ label, type: 'date', get })
const number = (label, get) => ({ label, type: 'number', get })

export const RULE_FIELDS = {
  company: text('Company', (l) => l.company),
  contact: text('Any contact name', (l) => [l.contact1, l.contact2].filter(Boolean).join(' | ')),
  designation: text('Designation', (l) => l.designation),
  notes: text('Notes', (l) => l.notes),
  linkedin: text('LinkedIn URL', (l) => [l.linkedin1, l.linkedin2].filter(Boolean).join(' | ')),
  segment: dim('segment'), sector: dim('sector'), status: dim('status'), owner: dim('owner'),
  connection: dim('connection'), nextAction: dim('nextAction'), roleGroup: dim('roleGroup'),
  country: dim('country'), market: dim('market'), stage: dim('stage'), signal: dim('signal'),
  lastActivity: date('Last activity', (l) => l.lastActivity),
  nextFollowUp: date('Next follow-up', (l) => l.nextFollowUp),
  createdAt: date('Added on', (l) => (l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-CA') : null)),
  updatedAt: date('Last edited', (l) => (l.updatedAt ? new Date(l.updatedAt).toLocaleDateString('en-CA') : null)),
  sno: number('S.No', (l) => l.sno),
  daysSince: number('Days since activity', (l) => l.daysSince),
  daysOverdue: number('Days overdue', (l) => l.daysOverdue)
}
export const DATE_FIELDS = ['lastActivity', 'nextFollowUp', 'createdAt', 'updatedAt']

export const OPS = {
  text: [['contains', 'contains'], ['ncontains', 'does not contain'], ['eq', 'is exactly'], ['starts', 'starts with'], ['empty', 'is empty'], ['nempty', 'is not empty']],
  dim: [['in', 'is any of'], ['nin', 'is none of'], ['empty', 'is empty'], ['nempty', 'is not empty']],
  number: [['between', 'is between'], ['gte', 'is at least'], ['lte', 'is at most'], ['eq', 'equals'], ['empty', 'is empty'], ['nempty', 'is not empty']],
  date: [
    ['between', 'is between'], ['on', 'is on'], ['before', 'is before'], ['after', 'is after'],
    ['today', 'is today'], ['yesterday', 'was yesterday'], ['last7', 'in the last 7 days'], ['last30', 'in the last 30 days'],
    ['thisweek', 'this week'], ['thismonth', 'this month'], ['lastmonth', 'last month'], ['next7', 'in the next 7 days'],
    ['overdue', 'is overdue (before today)'], ['empty', 'is empty'], ['nempty', 'is not empty']
  ]
}
/** Operators that need no value, one value, or two. */
export const opArity = (type, op) =>
  op === 'between' ? 2
    : ['empty', 'nempty'].includes(op) ? 0
      : type === 'date' && !['on', 'before', 'after'].includes(op) ? 0 : 1

export const newRule = (field = 'company') => {
  const type = RULE_FIELDS[field].type
  return { id: uid('r'), field, op: OPS[type][0][0], a: type === 'dim' ? [] : '', b: '' }
}
export const newGroup = (op = 'and') => ({ id: uid('g'), op, rules: [newRule()] })

/* ---------- evaluation ---------- */

export function testDate(v, op, a, b, now = today()) {
  if (op === 'empty') return !v
  if (!v) return false
  switch (op) {
    case 'nempty': return true
    case 'between': return (!a || v >= a) && (!b || v <= b)
    case 'on': return v === a
    case 'before': return v < a
    case 'after': return v > a
    case 'today': return v === now
    case 'yesterday': return v === addDays(now, -1)
    case 'last7': return v <= now && v >= addDays(now, -6)
    case 'last30': return v <= now && v >= addDays(now, -29)
    case 'thisweek': return v >= startOfWeek(now) && v <= addDays(startOfWeek(now), 6)
    case 'thismonth': return v.slice(0, 7) === now.slice(0, 7)
    case 'lastmonth': { const s = addMonths(startOfMonth(now), -1); return v >= s && v <= endOfMonth(s) }
    case 'next7': return v >= now && v <= addDays(now, 7)
    case 'overdue': return v < now
    default: return true
  }
}

/** A rule the user has not finished typing must not hide everything. */
export function ruleReady(r) {
  const f = RULE_FIELDS[r.field]
  if (!f) return false
  const n = opArity(f.type, r.op)
  if (n === 0) return true
  if (f.type === 'dim') return r.a?.length > 0
  const set = (v) => v !== '' && v != null
  return n === 2 ? set(r.a) || set(r.b) : set(r.a)
}

function testRule(l, r, now) {
  const f = RULE_FIELDS[r.field]
  const v = f.get(l)
  if (f.type === 'date') return testDate(v, r.op, r.a, r.b, now)
  const isEmpty = v == null || v === '' || (Array.isArray(v) && !v.length)
  if (r.op === 'empty') return isEmpty
  if (r.op === 'nempty') return !isEmpty
  if (f.type === 'dim') {
    const hit = r.a.some((x) => hasValue(l, f.dim, x))
    return r.op === 'in' ? hit : !hit
  }
  if (f.type === 'number') {
    if (isEmpty) return false
    const n = +v, a = r.a === '' || r.a == null ? null : +r.a, b = r.b === '' || r.b == null ? null : +r.b
    if (r.op === 'between') return (a == null || n >= a) && (b == null || n <= b)
    return r.op === 'gte' ? n >= a : r.op === 'lte' ? n <= a : n === a
  }
  const s = String(v ?? '').toLowerCase(), q = String(r.a).trim().toLowerCase()
  switch (r.op) {
    case 'contains': return s.includes(q)
    case 'ncontains': return !s.includes(q)
    case 'eq': return s.trim() === q
    case 'starts': return s.trimStart().startsWith(q)
    default: return true
  }
}

const activeRules = (g) => (g?.rules ?? []).filter((r) => (r.rules ? activeRules(r).length : ruleReady(r)))
export function testGroup(l, g, now) {
  const rules = activeRules(g)
  if (!rules.length) return true
  const test = (r) => (r.rules ? testGroup(l, r, now) : testRule(l, r, now))
  return g.op === 'or' ? rules.some(test) : rules.every(test)
}

const testFacet = (l, key, f) =>
  (!f.in?.length || f.in.some((v) => hasValue(l, key, v))) && !(f.ex?.length && f.ex.some((v) => hasValue(l, key, v)))

/** Compile a filter (plus optional drill path) into independent named predicates. */
export function compile(filter, path = [], now = today()) {
  const tests = []
  const words = (filter.q ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length) tests.push(['q', (l) => words.every((w) => l.search.includes(w))])
  for (const [key, f] of Object.entries(filter.facets ?? {})) {
    if (DIMS[key] && (f.in?.length || f.ex?.length)) tests.push([key, (l) => testFacet(l, key, f)])
  }
  if (filter.hasLinkedIn) tests.push(['hasLinkedIn', (l) => l.hasLinkedIn === (filter.hasLinkedIn === 'yes')])
  const d = filter.date
  if (d?.op && ruleReady({ field: d.field, op: d.op, a: d.a, b: d.b })) {
    tests.push(['date', (l) => testDate(RULE_FIELDS[d.field].get(l), d.op, d.a, d.b, now)])
  }
  if (activeRules(filter.advanced).length) tests.push(['advanced', (l) => testGroup(l, filter.advanced, now)])
  // A level on one dimension counts as that filter, so its list still offers the alternatives.
  for (const c of path) tests.push([c.conds.length === 1 ? c.conds[0].dim : 'drill', (l) => matchConds(l, c.conds)])
  return tests
}
export function applyFilter(leads, filter, path = [], now = today()) {
  const tests = compile(filter, path, now).map((t) => t[1])
  return tests.length ? leads.filter((l) => tests.every((t) => t(l))) : leads
}

/**
 * Live counts for every option in one pass. An option's count is how many leads you would see
 * if you picked it, so a facet's own selection does not affect its own counts.
 */
export function facetCounts(leads, filter, path = [], now = today()) {
  const tests = compile(filter, path, now)
  const counts = Object.fromEntries([...FACETS, 'hasLinkedIn'].map((k) => [k, new Map()]))
  for (const l of leads) {
    let failed = null, many = false
    for (const [key, t] of tests) {
      if (!t(l)) {
        if (failed && failed !== key) { many = true; break }
        failed = key
      }
    }
    if (many) continue
    for (const key of failed ? [failed] : [...FACETS, 'hasLinkedIn']) {
      const map = counts[key]
      if (!map) continue
      if (key === 'hasLinkedIn') { const v = l.hasLinkedIn ? 'yes' : 'no'; map.set(v, (map.get(v) ?? 0) + 1); continue }
      const v = DIMS[key].get(l)
      for (const x of Array.isArray(v) ? (v.length ? v : ['']) : [v]) map.set(x, (map.get(x) ?? 0) + 1)
    }
  }
  return counts
}

/* ---------- description: chips, exports and PDF footers ---------- */

export function describeRule(r, ctx) {
  const f = RULE_FIELDS[r.field]
  const op = OPS[f.type].find((o) => o[0] === r.op)?.[1] ?? r.op
  const n = opArity(f.type, r.op)
  const val = (v) => (f.type === 'date' && isISO(v) ? fmtDate(v) : v === '' || v == null ? 'any' : String(v))
  if (n === 0) return `${f.label} ${op}`
  if (f.type === 'dim') return `${f.label} ${op} ${r.a.map((v) => dimText(f.dim, v, ctx)).join(', ')}`
  return `${f.label} ${op} ${val(r.a)}${n === 2 ? ` and ${val(r.b)}` : ''}`
}
export function describeGroup(g, ctx) {
  return activeRules(g).map((r) => (r.rules ? `(${describeGroup(r, ctx)})` : describeRule(r, ctx))).join(g.op === 'or' ? ' OR ' : ' AND ')
}

/** Removable chips. Each knows how to remove itself from a filter object. */
export function chips(filter, ctx) {
  const out = []
  if (filter.q?.trim()) out.push({ key: 'q', label: `Search: ${filter.q.trim()}`, remove: (f) => { f.q = '' } })
  // Not only the panel's facets: a chart can also filter by company, month, day or lead.
  for (const key of Object.keys(DIMS)) {
    const f = filter.facets?.[key]
    for (const side of ['in', 'ex']) {
      for (const v of f?.[side] ?? []) {
        out.push({
          key: `${key}:${side}:${v}`, exclude: side === 'ex',
          label: `${DIMS[key].label}${side === 'ex' ? ' is not' : ':'} ${dimText(key, v, ctx)}`,
          remove: (t) => { t.facets[key][side] = t.facets[key][side].filter((x) => x !== v) }
        })
      }
    }
  }
  if (filter.hasLinkedIn) out.push({ key: 'li', label: filter.hasLinkedIn === 'yes' ? 'Has LinkedIn' : 'No LinkedIn', remove: (f) => { f.hasLinkedIn = '' } })
  const d = filter.date
  if (d?.op && ruleReady({ field: d.field, op: d.op, a: d.a, b: d.b })) {
    out.push({ key: 'date', label: describeRule({ field: d.field, op: d.op, a: d.a, b: d.b }, ctx), remove: (f) => { f.date = { ...f.date, op: '', a: '', b: '' } } })
  }
  const rules = activeRules(filter.advanced)
  if (filter.advanced?.op === 'or' && rules.length > 1) {
    out.push({ key: 'adv', label: describeGroup(filter.advanced, ctx), remove: (f) => { f.advanced = { op: 'and', rules: [] } } })
  } else {
    for (const r of rules) {
      out.push({
        key: r.id, label: r.rules ? describeGroup(r, ctx) : describeRule(r, ctx),
        remove: (f) => { f.advanced.rules = f.advanced.rules.filter((x) => x.id !== r.id) }
      })
    }
  }
  return out
}
/** What a filter list shows as picked: its own choices, or the drill-down level on that dimension. */
export function pickedFacet(filter, path, dim) {
  const own = filter.facets?.[dim]
  if (own?.in?.length) return own
  const level = path.filter((c) => c.conds.length === 1 && c.conds[0].dim === dim).map((c) => c.conds[0].value)
  return level.length ? { in: level, ex: own?.ex ?? [] } : own
}
/** Drill-down levels that stay once `dim` is chosen in a filter: the new choice replaces the old level. */
export const pathWithout = (path, dim) => path.filter((c) => !(c.conds.length === 1 && c.conds[0].dim === dim))
export const describeFilter = (filter, path, ctx) => [
  ...path.map((c) => `${c.conds.length === 1 ? DIMS[c.conds[0].dim].label : 'Drill-down'}: ${c.label}`), ...chips(filter, ctx).map((c) => c.label)
]
export const isFiltered = (filter, path = []) => compile(filter, path).length > 0

/** Merge a possibly older or partial stored filter with the current shape. */
export function normalizeFilter(f) {
  const base = emptyFilter()
  if (!f || typeof f !== 'object') return base
  const c = clone(f)
  return { ...base, ...c, date: { ...base.date, ...c.date }, facets: c.facets ?? {}, advanced: c.advanced?.rules ? c.advanced : base.advanced }
}
