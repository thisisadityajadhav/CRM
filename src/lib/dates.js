/** Dates are plain 'YYYY-MM-DD' strings throughout: sortable, timezone-proof and easy to store. */

const pad = (n) => String(n).padStart(2, '0')
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => toISO(new Date())

/** Build an ISO date, returning null for impossible dates such as 31 Feb. */
export function makeISO(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100)) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export function addDays(iso, n) {
  return new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10)
}
export const diffDays = (a, b) => Math.round((utc(a) - utc(b)) / 864e5)
/** 0 = Monday … 6 = Sunday */
export const weekday = (iso) => (new Date(utc(iso)).getUTCDay() + 6) % 7
export const startOfWeek = (iso) => addDays(iso, -weekday(iso))
export const startOfMonth = (iso) => iso.slice(0, 8) + '01'
export function endOfMonth(iso) {
  const [y, m] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}
export function addMonths(iso, n) {
  const [y, m] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10)
}
export const isISO = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export function fmtDate(iso, { year = true } = {}) {
  if (!isISO(iso)) return ''
  const [y, m, d] = iso.split('-')
  return `${+d} ${MONTHS[+m - 1]}${year ? ' ' + y : ''}`
}
export function fmtMonth(ym) {
  const [y, m] = ym.split('-')
  return `${MONTHS[+m - 1]} ${y}`
}
export function fmtRelative(iso, now = today()) {
  if (!isISO(iso)) return ''
  const n = diffDays(iso, now)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n < 0 && n > -30) return `${-n} days ago`
  if (n > 0 && n < 30) return `In ${n} days`
  return fmtDate(iso)
}
export function fmtDateTime(ts) {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const MONTH_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const monthNo = (s) => MONTHS.findIndex((m) => s.toLowerCase().startsWith(m.toLowerCase())) + 1
const year4 = (y) => (y == null || y === '' ? null : +y < 100 ? 2000 + +y : +y)

/** One pattern per written form, tried together so each piece of text is only read once. */
const DATE_RE = new RegExp(
  [
    `(?<iy>20\\d{2})[-/.](?<im>\\d{1,2})[-/.](?<id>\\d{1,2})(?!\\d)`,
    `(?<![\\d.])(?<a>\\d{1,2})(?<sep>[-/.])(?<b>\\d{1,2})\\k<sep>(?<ny>20\\d{2}|\\d{2})(?!\\d)`,
    `(?<![\\d.$€£₹])(?<dd>\\d{1,2})(?:st|nd|rd|th)?[\\s\\-/.]*(?:of\\s+)?(?<dm>${MONTH_RE})\\b\\.?(?:[\\s,\\-/.']*(?<dy>20\\d{2}|\\d{2}(?!\\d|\\s*(?:st|nd|rd|th|:|%|days?|m\\b|million|k\\b))))?`,
    `\\b(?<mm>${MONTH_RE})\\b\\.?\\s*[\\-/]?\\s*(?<md>\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[,\\s]*(?:million|billion|%))(?:[\\s,\\-/.']*(?<my>20\\d{2}))?`,
    `(?<![\\d./$€£₹-])(?!24/7\\b)(?<sa>\\d{1,2})/(?<sb>\\d{1,2})(?![\\d/.%-]|\\s*(?:days?|leads?|people))`
  ].join('|'),
  'gi'
)

/** Find every date in a text. Year-less dates resolve to the most recent past occurrence. */
export function findDates(text, { order = 'DMY', now = today() } = {}) {
  const out = []
  const numeric = (a, b, y) => {
    let [d, m] = order === 'MDY' ? [b, a] : [a, b]
    if (m > 12 && d <= 12) [d, m] = [m, d]
    return makeISO(y, m, d)
  }
  const noYear = (build) => {
    const y = +now.slice(0, 4)
    const iso = build(y)
    // Allow a little future so "next follow-up 3 Jan" written in late December stays in the future.
    if (iso && diffDays(iso, now) > 45) return build(y - 1)
    if (iso && diffDays(iso, now) < -330) return build(y + 1) ?? iso
    return iso
  }
  for (const m of String(text ?? '').matchAll(DATE_RE)) {
    const g = m.groups
    let iso = null
    if (g.iy) iso = makeISO(+g.iy, +g.im, +g.id)
    else if (g.a) iso = numeric(+g.a, +g.b, year4(g.ny))
    else if (g.dd) iso = g.dy ? makeISO(year4(g.dy), monthNo(g.dm), +g.dd) : noYear((y) => makeISO(y, monthNo(g.dm), +g.dd))
    else if (g.mm) iso = g.my ? makeISO(year4(g.my), monthNo(g.mm), +g.md) : noYear((y) => makeISO(y, monthNo(g.mm), +g.md))
    else if (g.sa) iso = noYear((y) => numeric(+g.sa, +g.sb, y))
    if (iso) out.push({ iso, index: m.index, length: m[0].length, text: m[0] })
  }
  return out
}

/** Read a spreadsheet cell or typed value as a date. */
export function parseDate(v, opts) {
  if (v == null || v === '') return null
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10)
  if (typeof v === 'number') {
    if (v < 32874 || v > 73050) return null // Excel serials for 1990–2100
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10)
  }
  const s = String(v).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return makeISO(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10))
  return findDates(s, opts)[0]?.iso ?? null
}
