import { CONNECTIONS, NEXT_ACTIONS, NEXT_ACTION_VALUES, CONNECTION_VALUES, ROLE_GROUPS, STAGE_VALUES, STATUS_VALUES, STATUS_BY_VALUE } from './constants.js'
import { fmtDate, fmtMonth, startOfWeek } from './dates.js'

/**
 * Dimensions are the single definition of "what belongs to this bucket". Charts count with them,
 * drill-down filters with them, and "View records" lists with them, so the numbers always agree.
 *
 * get() returns a string, or an array when a lead can sit in several buckets. '' means "empty".
 * ctx = { people: Map, segments: Map }
 */
const byList = (list) => (a, b) => {
  const x = list.indexOf(a), y = list.indexOf(b)
  return (x < 0 ? 999 : x) - (y < 0 ? 999 : y)
}
const SIGNALS = ['Overdue', 'Due today', 'Due in 7 days', 'Undated follow-up', 'Active today', 'Working', 'Open', 'On track', 'Closed']

/** How far a lead has got: exactly one value each, unlike the cumulative funnel stages. */
export const PROGRESS = ['Not contacted yet', 'Contacted', 'Connected', 'Followed up', 'Replied', 'Converted']

export const DIMS = {
  segment: {
    label: 'Segment', plural: 'segments', icon: 'Files', get: (l) => l.segmentId,
    text: (v, ctx) => ctx.segments.get(v)?.label || ctx.segments.get(v)?.name || 'Unknown segment',
    sort: (a, b, ctx) => (ctx.segments.get(a)?.order ?? 99) - (ctx.segments.get(b)?.order ?? 99)
  },
  sector: { label: 'Sector', plural: 'sectors', icon: 'OfficeBuilding', get: (l) => l.sector || '', empty: 'No sector' },
  status: {
    label: 'Status', plural: 'statuses', icon: 'Flag', get: (l) => l.status,
    text: (v) => STATUS_BY_VALUE[v]?.short ?? v, sort: byList(STATUS_VALUES), color: (v) => STATUS_BY_VALUE[v]?.tone
  },
  company: { label: 'Company', plural: 'companies', icon: 'School', get: (l) => l.companyKey, empty: 'No company name', text: (v, ctx) => ctx.companies?.get(v) ?? v },
  lead: { label: 'Lead', plural: 'leads', icon: 'User', get: (l) => l.id, text: (v, ctx) => ctx.leadName?.(v) ?? v },
  owner: {
    label: 'Owner', plural: 'owners', icon: 'Avatar', get: (l) => l.ownerId || '', empty: 'Unassigned',
    text: (v, ctx) => ctx.people.get(v)?.name ?? 'Removed person'
  },
  connection: {
    label: 'Connection', plural: 'connections', icon: 'Connection', get: (l) => l.connection, empty: 'Not known',
    sort: byList(CONNECTION_VALUES), color: (v) => CONNECTIONS.find((c) => c.value === v)?.tone
  },
  nextAction: {
    label: 'Next action', plural: 'next actions', icon: 'Pointer', get: (l) => l.nextAction,
    sort: byList(NEXT_ACTION_VALUES), color: (v) => NEXT_ACTIONS.find((c) => c.value === v)?.tone
  },
  roleGroup: { label: 'Role group', plural: 'role groups', icon: 'Postcard', get: (l) => l.roleGroup, sort: byList(ROLE_GROUPS) },
  country: { label: 'Target country', plural: 'countries', icon: 'Location', get: (l) => l.countries, multi: true, empty: 'No country noted' },
  market: { label: 'Home market', plural: 'home markets', icon: 'MapLocation', get: (l) => l.market || '', empty: 'Not recorded' },
  month: {
    label: 'Month of last activity', plural: 'months', icon: 'Calendar', get: (l) => l.lastActivity?.slice(0, 7) ?? '',
    empty: 'No activity date', text: (v) => fmtMonth(v), sort: (a, b) => (a < b ? -1 : a > b ? 1 : 0)
  },
  day: { label: 'Activity day', plural: 'days', icon: 'Calendar', get: (l) => l.activityDays, multi: true, hidden: true, empty: 'No activity date', text: (v) => fmtDate(v) },
  week: { label: 'Active in week of', plural: 'weeks', get: (l) => [...new Set(l.activityDays.map(startOfWeek))], multi: true, hidden: true, empty: 'No activity date', text: (v) => fmtDate(v) },
  firstWeek: { label: 'First contacted in week of', plural: 'weeks', get: (l) => (l.touches[0]?.date ? startOfWeek(l.touches[0].date) : ''), hidden: true, empty: 'No activity date', text: (v) => fmtDate(v) },
  progress: { label: 'Progress', plural: 'steps', hidden: true, get: (l) => PROGRESS[Math.max(0, l.stage - 1)], sort: byList(PROGRESS) },
  stage: { label: 'Reached', plural: 'stages', icon: 'Filter', get: (l) => l.stages, multi: true, sort: byList(STAGE_VALUES) },
  signal: { label: 'Timing', plural: 'signals', icon: 'AlarmClock', get: (l) => l.signals, multi: true, sort: byList(SIGNALS) }
}
for (const [key, d] of Object.entries(DIMS)) d.key = key

export const DRILL_ORDER = ['segment', 'sector', 'status', 'company', 'lead']
export const DRILL_BY = ['segment', 'sector', 'status', 'company', 'lead', 'owner', 'connection', 'nextAction', 'roleGroup', 'country', 'month']

export const hasValue = (lead, dim, value) => {
  const v = DIMS[dim].get(lead)
  if (Array.isArray(v)) return v.length ? v.includes(value) : value === ''
  return v === value
}
export const dimText = (dim, value, ctx) => {
  const d = DIMS[dim]
  if (value === '' || value == null) return d.empty ?? 'Empty'
  return d.text ? d.text(value, ctx) : value
}

/** A drill crumb or chart datum is a list of { dim, value } conditions that must all hold. */
export const matchConds = (lead, conds) => conds.every((c) => hasValue(lead, c.dim, c.value))

/** Count leads per bucket: [{ value, label, count }] largest first, or in the dimension's own order. */
export function countBy(leads, dim, ctx, { ordered = false, includeEmpty = true } = {}) {
  const d = DIMS[dim]
  const map = new Map()
  for (const l of leads) {
    const v = d.get(l)
    if (Array.isArray(v)) {
      if (!v.length) map.set('', (map.get('') ?? 0) + 1)
      else for (const x of v) map.set(x, (map.get(x) ?? 0) + 1)
    } else map.set(v ?? '', (map.get(v ?? '') ?? 0) + 1)
  }
  if (!includeEmpty) map.delete('')
  const rows = [...map].map(([value, count]) => ({ value, count, label: dimText(dim, value, ctx) }))
  if (ordered && d.sort) rows.sort((a, b) => d.sort(a.value, b.value, ctx))
  else rows.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  return rows
}
export const uniqueCompanies = (leads) => {
  const s = new Set()
  for (const l of leads) if (l.companyKey) s.add(l.companyKey)
  return s.size
}
