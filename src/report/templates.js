import { emptyFilter } from '../lib/filter.js'

/** Every block a report can contain. `needs` hides blocks that make no sense without data. */
export const SECTIONS = [
  { key: 'cover', label: 'Cover' },
  { key: 'toc', label: 'Contents' },
  { key: 'insights', label: 'Insights' },
  { key: 'kpis', label: 'Key figures' },
  { key: 'funnel', label: 'Pipeline' },
  { key: 'flow', label: 'Lead flow' },
  { key: 'trend', label: 'Weekly outreach' },
  { key: 'status', label: 'Status' },
  { key: 'segments', label: 'Segments compared' },
  { key: 'segmentTable', label: 'Segment table' },
  { key: 'sectors', label: 'Sectors' },
  { key: 'breakdown', label: 'Breakdown by drill level' },
  { key: 'activity', label: 'Activity calendar' },
  { key: 'team', label: 'Team results table' },
  { key: 'workload', label: 'Workload' },
  { key: 'countries', label: 'Target countries' },
  { key: 'roles', label: 'Role groups' },
  { key: 'followups', label: 'Follow-up action list' },
  { key: 'tasks', label: 'Open tasks' },
  { key: 'leads', label: 'Lead list' }
]
export const SECTION_LABEL = Object.fromEntries(SECTIONS.map((s) => [s.key, s.label]))

const base = { subtitle: '', orientation: 'portrait', breakdown: 'sector', appendix: '', rowLimit: 200, useCurrent: true, filter: emptyFilter(), path: [] }
export const TEMPLATES = [
  { ...base, id: 'executive', name: 'Executive Summary', title: 'Executive Summary', about: 'The whole pipeline on a few pages.', icon: 'DataBoard', sections: ['cover', 'kpis', 'funnel', 'status', 'insights', 'flow', 'sectors', 'trend'] },
  { ...base, id: 'segments', name: 'Segment Performance', title: 'Segment Performance', about: 'How each tab is doing, with a page for each.', icon: 'Files', breakdown: 'sector', appendix: 'segment', sections: ['cover', 'toc', 'kpis', 'segments', 'segmentTable', 'sectors'] },
  { ...base, id: 'team', name: 'Team Performance', title: 'Team Performance', about: 'Results and workload, with a page for each person.', icon: 'Coordinate', breakdown: 'owner', appendix: 'owner', sections: ['cover', 'toc', 'kpis', 'team', 'workload', 'insights'] },
  { ...base, id: 'followups', name: 'Follow-up Action List', title: 'Follow-up Action List', about: 'Who to contact next, most overdue first.', icon: 'AlarmClock', orientation: 'landscape', rowLimit: 500, sections: ['followups', 'tasks'] },
  { ...base, id: 'contacts', name: 'Contact List', title: 'Contact List', about: 'Everyone in your filters, with LinkedIn, status and last activity.', icon: 'User', orientation: 'landscape', rowLimit: 1500, sections: ['leads'] },
  { ...base, id: 'custom', name: 'Custom', title: 'Lead Report', about: 'Choose the sections, order and filters yourself.', icon: 'Operation', sections: ['cover', 'kpis', 'funnel', 'breakdown', 'leads'] }
]
