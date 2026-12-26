import { STATUS_BY_VALUE } from './constants.js'

/**
 * Lead columns, shared by the table, the export dialog and report tables.
 * value(lead, ctx) is what gets exported; `edit` names the stored field that inline editing writes.
 */
export const COLUMNS = [
  { key: 'company', label: 'Company', width: 210, value: (l) => l.company, edit: 'company', editor: 'text', fixed: true },
  { key: 'segment', label: 'Segment', width: 170, value: (l, c) => c.segments.get(l.segmentId)?.label || c.segments.get(l.segmentId)?.name || '' },
  { key: 'sno', label: 'S.No', width: 80, value: (l) => l.sno ?? '', edit: 'sno', editor: 'number', off: true, align: 'right' },
  { key: 'sector', label: 'Sector', width: 160, value: (l) => l.sector ?? '', edit: 'sector', editor: 'text' },
  { key: 'market', label: 'Home Market', width: 130, value: (l) => l.market ?? '', edit: 'market', editor: 'text', off: true },
  { key: 'status', label: 'Status', width: 158, value: (l) => l.status, display: (l) => STATUS_BY_VALUE[l.status]?.short, edit: 'status', editor: 'status' },
  { key: 'owner', label: 'Owner', width: 150, value: (l, c) => c.people.get(l.ownerId)?.name ?? '', edit: 'ownerId', editor: 'owner' },
  { key: 'contact1', label: 'Contact 1', width: 170, value: (l) => l.contact1 ?? '', edit: 'contact1', editor: 'text' },
  { key: 'linkedin1', label: 'LinkedIn 1', width: 110, value: (l) => l.linkedin1 ?? '', edit: 'linkedin1', editor: 'link', link: true },
  { key: 'contact2', label: 'Contact 2', width: 160, value: (l) => l.contact2 ?? '', edit: 'contact2', editor: 'text', off: true },
  { key: 'linkedin2', label: 'LinkedIn 2', width: 110, value: (l) => l.linkedin2 ?? '', edit: 'linkedin2', editor: 'link', link: true, off: true },
  { key: 'designation', label: 'Designation', width: 190, value: (l) => l.designation ?? '', edit: 'designation', editor: 'text' },
  { key: 'mappedRole', label: 'Mapped Role', width: 130, value: (l) => l.mappedRole ?? '', edit: 'mappedRole', editor: 'text', off: true },
  { key: 'connection', label: 'Connection', width: 142, value: (l) => l.connection, edit: 'connectionSet', editor: 'connection' },
  { key: 'lastActivity', label: 'Last Activity', width: 128, value: (l) => l.lastActivity ?? '', date: true, edit: 'lastActivitySet', editor: 'date' },
  { key: 'nextFollowUp', label: 'Next Follow-up', width: 142, value: (l) => l.nextFollowUp ?? '', date: true, edit: 'nextFollowUpSet', editor: 'date' },
  { key: 'nextAction', label: 'Next Action', width: 160, value: (l) => l.nextAction, edit: 'nextActionSet', editor: 'nextAction' },
  { key: 'notes', label: 'Notes', width: 280, value: (l) => l.notes ?? '', edit: 'notes', editor: 'textarea' },
  { key: 'roleGroup', label: 'Role Group', width: 150, value: (l) => l.roleGroup, off: true },
  { key: 'countries', label: 'Target Countries', width: 170, value: (l) => l.countries.join(', '), off: true },
  { key: 'daysOverdue', label: 'Days Overdue', width: 118, value: (l) => l.daysOverdue ?? '', off: true, align: 'right' }
]
export const COLUMN_BY_KEY = Object.fromEntries(COLUMNS.map((c) => [c.key, c]))
export const DEFAULT_COLUMNS = COLUMNS.filter((c) => !c.off).map((c) => c.key)

const RANK = { status: (l) => l.statusOrder, segment: (l, c) => c.segments.get(l.segmentId)?.order ?? 99 }
export function sortLeads(leads, { key, dir } = {}, ctx) {
  if (!key) return leads
  const col = COLUMN_BY_KEY[key]
  const get = RANK[key] ?? col.value
  const s = dir === 'desc' ? -1 : 1
  return leads
    .map((l) => [get(l, ctx), l])
    .sort(([a], [b]) => {
      const ea = a === '' || a == null, eb = b === '' || b == null
      if (ea || eb) return ea - eb // blanks always last
      return s * (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }))
    })
    .map((x) => x[1])
}
