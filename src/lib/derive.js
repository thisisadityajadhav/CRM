import { addDays, diffDays, today } from './dates.js'
import { readConnection, readCountries, readTouches } from './notes.js'
import { CLOSED_STATUSES, FOLLOWUP_DAYS, FOLLOWUP_STATUSES, STAGE_VALUES, STATUS_BY_VALUE } from './constants.js'

export const companyKey = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export const isLinkedIn = (url) => /(^|\.|\/\/)linkedin\.com\//i.test(String(url ?? ''))
/** Only ever hand http(s) links to the page. */
export function safeUrl(url) {
  let s = String(url ?? '').trim()
  if (!s) return ''
  if (/^(www\.|[a-z]{0,3}\.?linkedin\.com)/i.test(s)) s = 'https://' + s
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch {
    return ''
  }
}

const ROLE_RULES = [
  ['Founder / CEO', /\b(ceo|c\.e\.o|chief executive|(?:co-?)?founder|managing director|md\b|president(?! of)|owner|chair(?:man|person|woman)?|country (?:head|manager)|general manager|managing partner)/i],
  ['Marketing', /\b(cmo|marketing|brand|demand gen|content|digital|performance|media|advertis\w*|creative)\b/i],
  ['Sales / Growth', /\b(cro|cbo|sales|revenue|growth|business development|bd|commercial|partnerships?|account)\b/i],
  ['Product / Technology', /\b(cto|cio|cpo|cdo|technolog\w*|engineering|product|it|data|ai|software|developer|scientific|r&d|research)\b/i],
  ['Finance', /\b(cfo|financ\w*|accounts|treasur\w*|investor)\b/i],
  ['People / HR', /\b(chro|hr|human resources?|people|talent|recruit\w*)\b/i],
  ['Operations', /\b(coo|operations?|supply chain|logistics|procurement|admin\w*|strategy)\b/i],
  ['Communications', /\b(communications?|pr|public relations|corporate affairs|public affairs)\b/i],
  ['Other leadership', /\b(chief|c[a-z]o|vp|svp|evp|vice president|president|director|head|partner|principal|board|lead|leader)\b/i]
]
export function roleGroup(lead) {
  const mapped = lead.mappedRole?.trim()
  if (mapped) {
    if (/^ceo$/i.test(mapped)) return 'Founder / CEO'
    if (/^marketing$/i.test(mapped)) return 'Marketing'
  }
  const text = [mapped, lead.designation].filter(Boolean).join(' ').trim()
  if (!text) return 'No role recorded'
  return ROLE_RULES.find(([, re]) => re.test(text))?.[0] ?? 'Other'
}

function stageIndex(l) {
  const { status, connection, lastActivity } = l
  if (status === 'Converted') return 6
  if (status === 'In Progress' || connection === 'Replied') return 5
  if (FOLLOWUP_STATUSES.includes(status)) return 4
  if (connection === 'Accepted' || connection === 'Connected') return 3
  if (status !== 'Not contacted' || connection || lastActivity) return 2
  return l.hasLinkedIn ? 1 : 0
}

function nextAction(l, now) {
  if (l.nextActionSet) return l.nextActionSet
  if (CLOSED_STATUSES.includes(l.status)) return 'Closed'
  if (l.nextFollowUp && l.nextFollowUp > now) return 'Scheduled'
  if (l.nextFollowUpSet && l.nextFollowUp <= now) return 'Follow up now'
  if (l.connection === 'Replied') return 'Reply to them'
  if (l.status === 'Not contacted') {
    if (l.connection || l.lastActivity) return 'Update status'
    return l.hasLinkedIn ? 'Send request' : 'Find LinkedIn'
  }
  if (l.connection === 'Request pending') return 'Await acceptance'
  if (l.connection === 'Accepted' || l.connection === 'Connected') {
    // The follow-up sequence covers these statuses. Beyond them someone has to decide what happens next.
    if (l.status in FOLLOWUP_DAYS || l.status === 'Follow-up') return 'Follow up now'
    return 'Update status'
  }
  if (!l.hasLinkedIn) return 'Find LinkedIn'
  return 'Check connection'
}

/** Turn a stored lead into the enriched, read-only record every screen uses. */
export function enrich(lead, { now = today(), dateOrder = 'DMY' } = {}) {
  const { touches, scheduled } = readTouches(lead.notes, { order: dateOrder, now })
  const l = { ...lead }
  l.touches = touches
  l.connection = lead.connectionSet || readConnection(lead.notes)
  l.lastActivity = lead.lastActivitySet || touches.at(-1)?.date || null
  l.hasLinkedIn = isLinkedIn(lead.linkedin1) || isLinkedIn(lead.linkedin2)
  l.companyKey = companyKey(lead.company)
  const closed = CLOSED_STATUSES.includes(lead.status)
  const warm = l.connection === 'Accepted' || l.connection === 'Connected'
  const days = FOLLOWUP_DAYS[lead.status]
  l.nextFollowUp = closed
    ? null
    : lead.nextFollowUpSet || scheduled || (warm && days && l.lastActivity ? addDays(l.lastActivity, days) : null)
  l.nextAction = nextAction(l, now)
  l.countries = readCountries(lead.notes)
  l.roleGroup = roleGroup(lead)
  l.stage = stageIndex(l)
  l.stages = STAGE_VALUES.slice(0, l.stage + 1)
  l.activityDays = [...new Set([...touches.map((t) => t.date), ...(l.lastActivity ? [l.lastActivity] : [])])]
  l.daysSince = l.lastActivity ? diffDays(now, l.lastActivity) : null
  l.daysOverdue = l.nextFollowUp && l.nextFollowUp < now ? diffDays(now, l.nextFollowUp) : null
  l.signals = []
  if (l.nextFollowUp) {
    if (l.nextFollowUp < now) l.signals.push('Overdue')
    else if (l.nextFollowUp === now) l.signals.push('Due today')
    else if (diffDays(l.nextFollowUp, now) <= 7) l.signals.push('Due in 7 days')
  } else if (l.nextAction === 'Follow up now') l.signals.push('Undated follow-up')
  if (l.lastActivity === now) l.signals.push('Active today')
  if (l.stage >= 2 && !closed) l.signals.push('Working')
  if (closed) l.signals.push('Closed')
  else {
    l.signals.push('Open')
    if (!l.daysOverdue) l.signals.push('On track')
  }
  l.statusOrder = Object.keys(STATUS_BY_VALUE).indexOf(lead.status)
  l.search = [lead.company, lead.sector, lead.contact1, lead.contact2, lead.designation, lead.mappedRole, lead.market, lead.notes]
    .filter(Boolean).join('\n').toLowerCase()
  return Object.freeze(l)
}
