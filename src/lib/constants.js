/** Domain vocabulary. Every list here is ordered the way it should be displayed. */

export const STATUSES = [
  { value: 'Not contacted', short: 'Not contacted', tone: 'slate', light: '#94a0b8', dark: '#77839c' },
  { value: 'Contacted', short: 'Contacted', tone: 'sky', light: '#5aa9e6', dark: '#4f9bd6' },
  { value: 'First Followup ( 2 days)', short: 'First follow-up', tone: 'blue', light: '#3f7fe0', dark: '#4b86e4' },
  { value: 'Second Followup ( 7 days)', short: 'Second follow-up', tone: 'indigo', light: '#5b54e6', dark: '#7a74f0' },
  { value: 'Third Followup ( 14 days)', short: 'Third follow-up', tone: 'violet', light: '#8b45d6', dark: '#a56be6' },
  { value: 'Follow-up', short: 'Follow-up', tone: 'teal', light: '#0f9f9a', dark: '#17a8a2' },
  { value: 'In Progress', short: 'In progress', tone: 'amber', light: '#e09a12', dark: '#cf8f16' },
  { value: 'Converted', short: 'Converted', tone: 'green', light: '#1f9d55', dark: '#2aa862' },
  { value: 'Not Interested', short: 'Not interested', tone: 'rose', light: '#e0637f', dark: '#dd6581' },
  { value: 'Dead', short: 'Dead', tone: 'stone', light: '#6b6460', dark: '#8d8580' }
]
export const STATUS_VALUES = STATUSES.map((s) => s.value)
export const STATUS_BY_VALUE = Object.fromEntries(STATUSES.map((s) => [s.value, s]))
export const CLOSED_STATUSES = ['Converted', 'Not Interested', 'Dead']
export const FOLLOWUP_STATUSES = [
  'First Followup ( 2 days)', 'Second Followup ( 7 days)', 'Third Followup ( 14 days)', 'Follow-up'
]
/** Moving a lead into one of these means somebody reached out. */
export const OUTREACH_STATUSES = ['Contacted', ...FOLLOWUP_STATUSES]

/** Days until the next follow-up is due, counted from the last activity. */
export const FOLLOWUP_DAYS = {
  Contacted: 2,
  'First Followup ( 2 days)': 7,
  'Second Followup ( 7 days)': 14
}

export const CONNECTIONS = [
  { value: 'Replied', tone: 'green' },
  { value: 'Accepted', tone: 'teal' },
  { value: 'Connected', tone: 'indigo' },
  { value: 'Request pending', tone: 'amber' }
]
export const CONNECTION_VALUES = CONNECTIONS.map((c) => c.value)

export const NEXT_ACTIONS = [
  { value: 'Follow up now', tone: 'rose', icon: 'AlarmClock' },
  { value: 'Reply to them', tone: 'green', icon: 'ChatLineRound' },
  { value: 'Await acceptance', tone: 'amber', icon: 'Timer' },
  { value: 'Send request', tone: 'indigo', icon: 'Promotion' },
  { value: 'Find LinkedIn', tone: 'violet', icon: 'Search' },
  { value: 'Update status', tone: 'blue', icon: 'EditPen' },
  { value: 'Check connection', tone: 'sky', icon: 'Connection' },
  { value: 'Scheduled', tone: 'teal', icon: 'Calendar' },
  { value: 'Closed', tone: 'slate', icon: 'CircleCheck' }
]
export const NEXT_ACTION_VALUES = NEXT_ACTIONS.map((n) => n.value)

export const PRIORITIES = [
  { value: 'High', tone: 'rose' },
  { value: 'Medium', tone: 'amber' },
  { value: 'Low', tone: 'slate' }
]

/** Funnel stages. A lead counts in every stage up to the furthest one it reached. */
export const STAGES = [
  { value: 'All', hint: 'Every lead in the current view' },
  { value: 'Reachable', hint: 'Has a LinkedIn profile, or was already contacted' },
  { value: 'Contacted', hint: 'Outreach has started' },
  { value: 'Connected', hint: 'Accepted, connected, or further along' },
  { value: 'Followed up', hint: 'At least one follow-up, or further along' },
  { value: 'Replied / In progress', hint: 'Replied, in progress, or converted' },
  { value: 'Converted', hint: 'Status is Converted' }
]
export const STAGE_VALUES = STAGES.map((s) => s.value)

export const ROLE_GROUPS = [
  'Founder / CEO', 'Marketing', 'Sales / Growth', 'Product / Technology', 'Finance',
  'People / HR', 'Operations', 'Communications', 'Other leadership', 'Other', 'No role recorded'
]

/** The five workbook tabs, in order. `name` is the exact Excel tab name. */
export const DEFAULT_SEGMENTS = [
  { id: 'master', name: 'Master', layout: 'standard', order: 0 },
  { id: 'pharma', name: 'Pharma', layout: 'pharma', order: 1 },
  { id: 'startup-who-got-funding', name: 'Startup Who Got Funding', layout: 'standard', order: 2 },
  { id: 'business-targeting-internationa', name: 'Business Targeting Internationa', layout: 'standard', order: 3 },
  { id: 'leadership-movment-tracker', name: 'Leadership Movment Tracker', layout: 'standard', order: 4 }
]

export const PERSON_COLORS = [
  '#4f46e5', '#0e8f8a', '#c2410c', '#a21caf', '#15803d', '#0369a1', '#be123c', '#7c5c10', '#6d28d9', '#475569'
]

/** Editable lead fields that come from a workbook; these take part in the re-import merge. */
export const SOURCE_FIELDS = [
  'sno', 'company', 'sector', 'market', 'contact1', 'linkedin1', 'contact2', 'linkedin2',
  'designation', 'mappedRole', 'notes', 'status',
  'connectionSet', 'lastActivitySet', 'nextFollowUpSet', 'nextActionSet', 'ownerId'
]

export const FIELD_LABELS = {
  segmentId: 'Segment', sno: 'S.No', company: 'Company', sector: 'Sector', market: 'Home market',
  contact1: 'Contact 1', linkedin1: 'LinkedIn 1', contact2: 'Contact 2', linkedin2: 'LinkedIn 2',
  designation: 'Designation', mappedRole: 'Mapped role', notes: 'Notes', status: 'Status',
  connectionSet: 'Connection', lastActivitySet: 'Last activity', nextFollowUpSet: 'Next follow-up',
  nextActionSet: 'Next action', ownerId: 'Owner',
  name: 'Name', email: 'Email', role: 'Role', color: 'Colour', dailyTarget: 'Daily target', active: 'Active',
  title: 'Title', leadId: 'Lead', due: 'Due date', priority: 'Priority', done: 'Done', detail: 'Details',
  label: 'Label', pinned: 'Pinned', filter: 'Filters', sections: 'Sections'
}

export const uid = (prefix = '') => prefix + crypto.randomUUID().replace(/-/g, '').slice(0, 16)
