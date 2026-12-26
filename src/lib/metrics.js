import { STAGES, STAGE_VALUES, STATUSES, STATUS_BY_VALUE } from './constants.js'
import { addDays, addMonths, diffDays, endOfMonth, fmtDate, startOfMonth, startOfWeek, today } from './dates.js'
import { countBy, DIMS, dimText, hasValue, matchConds, PROGRESS, uniqueCompanies } from './dims.js'

export const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0)
export const fmtPct = (n, d) => (d ? `${pct(n, d)}%` : '–')
export const fmtNum = (n) => Number(n ?? 0).toLocaleString('en-US')
const plural = (n, one, many = one + 's') => `${fmtNum(n)} ${n === 1 ? one : many}`

const cond = (dim, value) => ({ dim, value })
export const countConds = (leads, conds) => leads.reduce((n, l) => n + (matchConds(l, conds) ? 1 : 0), 0)

/** Weekly counts of a dated fact. Returns null unless it spans at least three separate weeks. */
export function weeklySeries(dates, weeks = 12, now = today()) {
  const start = addDays(startOfWeek(now), -7 * (weeks - 1))
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(start, i * 7), count: 0 }))
  for (const d of dates) {
    if (!d || d < start || d > now) continue
    out[Math.floor(diffDays(d, start) / 7)].count++
  }
  return out.filter((w) => w.count).length >= 3 ? out : null
}

/** KPI cards. `history` holds only dates that genuinely exist in the data, never a made-up trend. */
export function kpis(leads, now = today()) {
  const total = leads.length
  const n = (conds) => countConds(leads, conds)
  const contacted = n([cond('stage', 'Contacted')])
  const connected = n([cond('stage', 'Connected')])
  const replied = n([cond('stage', 'Replied / In progress')])
  const converted = n([cond('stage', 'Converted')])
  const overdue = n([cond('signal', 'Overdue')])
  const active = n([cond('signal', 'Active today')])
  const unassigned = n([cond('owner', '')])
  const firstTouch = leads.map((l) => l.touches[0]?.date)
  const allTouches = leads.flatMap((l) => l.activityDays)
  return [
    { key: 'total', label: 'Total leads', value: total, conds: [], sub: plural(uniqueCompanies(leads), 'unique company', 'unique companies'), icon: 'Collection' },
    { key: 'contacted', label: 'Contacted', value: contacted, conds: [cond('stage', 'Contacted')], sub: `${fmtPct(contacted, total)} of leads`, icon: 'Promotion', history: weeklySeries(firstTouch, 12, now), historyLabel: 'First outreach per week, from dated notes' },
    { key: 'connected', label: 'Connected', value: connected, conds: [cond('stage', 'Connected')], sub: `${fmtPct(connected, contacted)} of contacted`, icon: 'Connection' },
    { key: 'replied', label: 'Replied / in progress', value: replied, conds: [cond('stage', 'Replied / In progress')], sub: `${fmtPct(replied, contacted)} of contacted`, icon: 'ChatLineRound' },
    { key: 'converted', label: 'Converted', value: converted, conds: [cond('stage', 'Converted')], sub: `${fmtPct(converted, contacted)} of contacted`, icon: 'Trophy' },
    { key: 'overdue', label: 'Overdue follow-ups', value: overdue, conds: [cond('signal', 'Overdue')], sub: `${fmtNum(n([cond('signal', 'Due today')]))} more due today`, icon: 'AlarmClock', tone: overdue ? 'rose' : null },
    { key: 'active', label: 'Active today', value: active, conds: [cond('signal', 'Active today')], sub: 'Leads with activity today', icon: 'Lightning', history: weeklySeries(allTouches, 12, now), historyLabel: 'Active lead-days per week' },
    { key: 'unassigned', label: 'Unassigned', value: unassigned, conds: [cond('owner', '')], sub: `${fmtPct(unassigned, total)} of leads`, icon: 'User' }
  ]
}

export function funnel(leads) {
  const counts = STAGE_VALUES.map((s) => countConds(leads, [cond('stage', s)]))
  return STAGES.map((s, i) => ({
    ...s, label: s.value, count: counts[i], conds: [cond('stage', s.value)],
    ofAll: pct(counts[i], counts[0]), ofPrev: i ? pct(counts[i], counts[i - 1]) : 100
  }))
}

export function segmentComparison(leads, ctx) {
  const stages = ['Contacted', 'Connected', 'Replied / In progress', 'Converted']
  return countBy(leads, 'segment', ctx, { ordered: true }).map((s) => {
    const own = leads.filter((l) => l.segmentId === s.value)
    return {
      ...s, companies: uniqueCompanies(own),
      overdue: countConds(own, [cond('signal', 'Overdue')]),
      stages: Object.fromEntries(stages.map((st) => [st, countConds(own, [cond('stage', st)])]))
    }
  })
}

export function heatmap(leads, now = today(), days = 182) {
  const map = new Map()
  for (const l of leads) for (const d of l.activityDays) if (d <= now) map.set(d, (map.get(d) ?? 0) + 1)
  let start = startOfWeek(addDays(now, -days + 1))
  // Follow the data: when nothing happened recently, show the period that ends at the last activity.
  const last = [...map.keys()].sort().at(-1)
  let end = now
  if (last && last < start) { end = endOfMonth(last); start = startOfWeek(addDays(end, -days + 1)) }
  const data = [...map].filter(([d]) => d >= start && d <= end)
  return { start, end, data, max: Math.max(0, ...data.map((d) => d[1])), total: data.reduce((n, d) => n + d[1], 0), hidden: map.size - data.length }
}

export function personStats(leads, tasks, person, now = today()) {
  const own = leads.filter((l) => l.ownerId === person.id)
  const n = (c) => countConds(own, c)
  const open = n([cond('signal', 'Open')])
  const contacted = n([cond('stage', 'Contacted')])
  return {
    person, leads: own, total: own.length, open, contacted,
    connected: n([cond('stage', 'Connected')]),
    replied: n([cond('stage', 'Replied / In progress')]),
    converted: n([cond('stage', 'Converted')]),
    overdue: n([cond('signal', 'Overdue')]),
    onTrack: n([cond('signal', 'On track')]),
    today: n([cond('signal', 'Active today')]),
    last7: own.filter((l) => l.activityDays.some((d) => d <= now && d > addDays(now, -7))).length,
    openTasks: tasks.filter((t) => t.ownerId === person.id && !t.done).length,
    lateTasks: tasks.filter((t) => t.ownerId === person.id && !t.done && t.due && t.due < now).length,
    companies: uniqueCompanies(own)
  }
}

/** Leads per bucket, split by how far each lead has got. The parts always add up to the total. */
export function progressMix(leads, dim, ctx, { ordered = false, includeEmpty = true } = {}) {
  const mix = new Map()
  for (const l of leads) {
    const v = DIMS[dim].get(l), at = Math.max(0, l.stage - 1)
    for (const k of Array.isArray(v) ? (v.length ? v : ['']) : [v]) { if (!mix.has(k)) mix.set(k, PROGRESS.map(() => 0)); mix.get(k)[at]++ }
  }
  return countBy(leads, dim, ctx, { ordered, includeEmpty }).map((r) => ({ ...r, mix: mix.get(r.value) ?? PROGRESS.map(() => 0), conds: [cond(dim, r.value)] }))
}

/** Where leads come from, how far they got, and what they need now. */
export function leadFlow(leads, ctx) {
  const steps = ['segment', 'progress', 'nextAction']
  const nodes = steps.flatMap((dim, depth) => countBy(leads, dim, ctx, { ordered: true }).map((r) => ({ id: `${dim}:${r.value}`, dim, depth, value: r.value, label: r.label, count: r.count, conds: [cond(dim, r.value)] })))
  const links = new Map()
  for (const l of leads) for (const [a, b] of [[0, 1], [1, 2]]) {
    const va = DIMS[steps[a]].get(l), vb = DIMS[steps[b]].get(l), k = `${steps[a]}:${va}|${steps[b]}:${vb}`
    if (!links.has(k)) links.set(k, { source: `${steps[a]}:${va}`, target: `${steps[b]}:${vb}`, count: 0, conds: [cond(steps[a], va), cond(steps[b], vb)], label: `${dimText(steps[a], va, ctx)} to ${dimText(steps[b], vb, ctx)}` })
    links.get(k).count++
  }
  return { nodes, links: [...links.values()] }
}

/** Real dated outreach per week. Starts at the first week with activity, at most half a year back. */
export function weeklyTrend(leads, now = today(), weeks = 26) {
  const first = new Map(), active = new Map(), bump = (m, k) => m.set(k, (m.get(k) ?? 0) + 1)
  for (const l of leads) { const f = DIMS.firstWeek.get(l); if (f) bump(first, f); for (const w of DIMS.week.get(l)) bump(active, w) }
  const end = startOfWeek(now), all = Array.from({ length: weeks }, (_, i) => addDays(end, -7 * (weeks - 1 - i)))
  const from = all.findIndex((w) => active.get(w) || first.get(w))
  if (from < 0) return []
  return all.slice(Math.min(from, weeks - 4)).map((w) => ({ week: w, active: active.get(w) ?? 0, first: first.get(w) ?? 0 }))
}

export function sectorTree(leads, ctx, limit = 40) {
  const contacted = new Map()
  for (const l of leads) if (l.stage >= 2) contacted.set(l.sector || '', (contacted.get(l.sector || '') ?? 0) + 1)
  const rows = countBy(leads, 'sector', ctx).map((r) => ({ ...r, contacted: contacted.get(r.value) ?? 0, conds: [cond('sector', r.value)] }))
  return { rows: rows.slice(0, limit), total: rows.length }
}

/**
 * Plain-language findings. Every sentence is computed from `leads`; a finding with too little data
 * behind it is left out rather than hedged.
 */
export function insights(leads, ctx, { now = today(), people = [], tasks = [] } = {}) {
  const out = []
  /** `rows` are the exact leads behind the sentence, so opening it always matches the number. */
  const add = (tone, text, rows) => out.push({ tone, text, ids: rows?.map((l) => l.id) ?? null })
  const having = (dim, value) => leads.filter((l) => hasValue(l, dim, value))
  const total = leads.length
  if (!total) return out
  const f = Object.fromEntries(funnel(leads).map((s) => [s.value, s.count]))
  const companies = uniqueCompanies(leads)
  add('info', `${plural(total, 'lead')} across ${plural(companies, 'unique company', 'unique companies')}; ${fmtNum(f.Contacted)} (${fmtPct(f.Contacted, total)}) have been contacted.`, having('stage', 'Contacted'))

  const overdue = leads.filter((l) => l.daysOverdue)
  if (overdue.length) {
    const worst = overdue.reduce((a, b) => (b.daysOverdue > a.daysOverdue ? b : a))
    add('warn', `${plural(overdue.length, 'follow-up is', 'follow-ups are')} overdue. The oldest is ${worst.company || 'an unnamed company'}, ${plural(worst.daysOverdue, 'day')} late.`, overdue)
  }
  const reply = countConds(leads, [cond('nextAction', 'Reply to them')])
  if (reply) add('good', `${plural(reply, 'lead has', 'leads have')} replied and ${reply === 1 ? 'is' : 'are'} waiting for an answer.`, having('nextAction', 'Reply to them'))
  if (f.Contacted >= 10) add('info', `${fmtPct(f.Connected, f.Contacted)} of contacted leads connected (${fmtNum(f.Connected)} of ${fmtNum(f.Contacted)}), and ${fmtPct(f.Converted, f.Contacted)} converted.`, having('stage', 'Connected'))

  const segs = segmentComparison(leads, ctx).filter((s) => s.stages.Contacted >= 10)
  if (segs.length >= 2) {
    const rate = (s) => s.stages.Connected / s.stages.Contacted
    const best = segs.reduce((a, b) => (rate(b) > rate(a) ? b : a)), low = segs.reduce((a, b) => (rate(b) < rate(a) ? b : a))
    if (rate(best) > rate(low)) add('good', `${best.label} connects best at ${fmtPct(best.stages.Connected, best.stages.Contacted)} of contacted leads; ${low.label} is lowest at ${fmtPct(low.stages.Connected, low.stages.Contacted)}.`, having('segment', best.value).filter((l) => l.stage >= 3))
  }
  const sectors = countBy(leads, 'sector', ctx, { includeEmpty: false })
  if (sectors.length >= 3) add('info', `${sectors[0].label} is the largest of ${fmtNum(sectors.length)} sectors with ${plural(sectors[0].count, 'lead')} (${fmtPct(sectors[0].count, total)}).`, having('sector', sectors[0].value))

  const pending = leads.filter((l) => l.nextAction === 'Await acceptance' && l.daysSince > 14)
  if (pending.length) add('warn', `${plural(pending.length, 'connection request has', 'connection requests have')} been pending for more than 14 days.`, pending)
  const noLi = leads.filter((l) => !l.hasLinkedIn)
  if (noLi.length) add('warn', `${plural(noLi.length, 'lead has', 'leads have')} no LinkedIn profile on file (${fmtPct(noLi.length, total)}).`, noLi)
  const un = countConds(leads, [cond('owner', '')])
  if (people.length && un) add('warn', `${plural(un, 'lead has', 'leads have')} no owner (${fmtPct(un, total)}).`, having('owner', ''))

  const stats = people.map((p) => personStats(leads, tasks, p, now)).filter((s) => s.contacted >= 10)
  if (stats.length >= 2) {
    const best = stats.reduce((a, b) => (b.connected / b.contacted > a.connected / a.contacted ? b : a))
    add('good', `${best.person.name} has the highest connection rate on the team: ${fmtPct(best.connected, best.contacted)} of ${plural(best.contacted, 'contacted lead')}.`, best.leads.filter((l) => l.stage >= 3))
  }
  const month = startOfMonth(now), prev = startOfMonth(addMonths(now, -1))
  const inRange = (a, b) => leads.filter((l) => l.activityDays.some((d) => d >= a && d < b))
  const active = inRange(month, addDays(now, 1)), thisM = active.length, lastM = inRange(prev, month).length
  if (thisM + lastM >= 5) add('info', `${plural(thisM, 'lead')} saw activity so far this month, against ${fmtNum(lastM)} in the whole of last month.`, active)
  const last = leads.reduce((a, l) => (l.lastActivity && l.lastActivity > a ? l.lastActivity : a), '')
  if (last && diffDays(now, last) > 14) add('warn', `No outreach has been dated since ${fmtDate(last)}, ${plural(diffDays(now, last), 'day')} ago.`, null)
  return out
}

export const statusColor = (v, dark) => STATUS_BY_VALUE[v]?.[dark ? 'dark' : 'light'] ?? '#94a0b8'
export const statusRows = (leads) => STATUSES
  .map((s) => ({ value: s.value, label: s.short, count: leads.reduce((n, l) => n + (hasValue(l, 'status', s.value) ? 1 : 0), 0), conds: [cond('status', s.value)] }))
  .filter((r) => r.count)
