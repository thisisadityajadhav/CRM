import * as echarts from 'echarts'
import * as C from '../lib/chartOptions.js'
import { fmtDate, fmtDateTime } from '../lib/dates.js'
import { countBy, DIMS, uniqueCompanies } from '../lib/dims.js'
import { safeUrl, isLinkedIn } from '../lib/derive.js'
import { fmtNum, fmtPct, funnel, heatmap, insights, kpis, personStats, sectorTree, segmentComparison, statusRows } from '../lib/metrics.js'
import { NEXT_ACTIONS, STATUS_BY_VALUE } from '../lib/constants.js'
import { SECTION_LABEL } from './templates.js'

const INK = '#151b36', INK2 = '#545b75', INK3 = '#747a91', LINE = '#e3e2db', ACCENT = '#4f46e5'
const PAGE = { portrait: [595.28, 841.89], landscape: [841.89, 595.28] }
const MARGIN = { x: 44, top: 62, bottom: 56 }
const T = C.chartTokens(false, 'Inter')
const SCALE = 1.32 // charts are laid out a little larger than print size so their text matches the page
const TONES = { rose: '#ae2d4b', green: '#15693a', amber: '#835400', indigo: '#4237c4', violet: '#6f2ab4', blue: '#1f51b0', sky: '#17608f', teal: '#0a6965', slate: '#4a5268', stone: '#57504c' }

/** Advance widths of the embedded Inter, per 1000 units, for characters 32–126. */
const WIDTHS = [281, 288, 466, 633, 642, 982, 644, 300, 365, 365, 501, 662, 288, 460, 288, 360, 648, 648, 648, 648, 648, 648, 648, 648, 648, 648, 288, 302, 662, 662, 662, 511, 966, 690, 654, 730, 722, 601, 590, 746, 743, 269, 571, 672, 565, 903, 753, 765, 639, 765, 644, 642, 646, 744, 690, 985, 682, 679, 629, 365, 360, 365, 471, 456, 323, 562, 612, 571, 612, 583, 370, 613, 591, 242, 242, 549, 242, 876, 591, 600, 612, 612, 376, 528, 327, 591, 562, 818, 546, 562, 552, 426, 333, 426, 662]
/** Without a canvas ECharts guesses text widths, and labels get clipped. Measure with the real font instead. */
echarts.setPlatformAPI({
  measureText(text, font) {
    const size = parseFloat(/([\d.]+)px/.exec(font ?? '')?.[1] ?? 12), bold = /\b(bold|[6-9]00)\b/.test(font ?? '') ? 1.03 : 1
    let n = 0
    for (const ch of String(text ?? '')) n += WIDTHS[ch.codePointAt(0) - 32] ?? 640
    return { width: (n / 1000) * size * bold }
  }
})

/** The embedded fonts cover Latin, Greek and Cyrillic. Drop emoji, and mark other scripts plainly. */
const UNSUPPORTED = /[^\u0009\u000a\u000d\u0020-\u024f\u0370-\u03ff\u0400-\u045f\u1e00-\u1eff\u2010-\u2027\u2030-\u203a\u20a0-\u20bf\u2116\u2122\u2190-\u2193\u2212\u2248\u2260-\u2265\u25cf\u2713]+/gu
export const clean = (v) => String(v ?? '').normalize('NFC').replace(/[\u{1f000}-\u{1faff}\u2600-\u27bf\ufe0f\u200b-\u200d]/gu, (c) => (c === '\u2713' ? c : '')).replace(UNSUPPORTED, '?').replace(/\s+/g, ' ').trim()
/** A single very long word would push a table past the page edge, so give it places to break. */
const soft = (v, n = 22) => clean(v).replace(new RegExp(`\\S{${n},}`, 'g'), (w) => w.match(new RegExp(`.{1,${n - 4}}`, 'g')).join('\u200b')).replace(/\u200b/g, ' ')
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

/** Draw a chart as vector SVG: sharp at any zoom, with no canvas involved. */
function chart(option, width, height) {
  const w = Math.round(width * SCALE), h = Math.round(height * SCALE)
  const c = echarts.init(null, C.chartTheme(T), { renderer: 'svg', ssr: true, width: w, height: h })
  c.setOption({ ...option, tooltip: { show: false } })
  let svg = c.renderToSVGString()
  c.dispose()
  // Clean up things the PDF engine does not need or read: styles, hit areas and non-Latin text.
  svg = svg.replace(/<style[\s\S]*?<\/style>/g, '').replace(/(<text[^>]*>)([\s\S]*?)(<\/text>)/g, (_, a, t, z) => a + t.replace(UNSUPPORTED, '?') + z)
  return { svg, width, height }
}

/**
 * Turn a report template and its data into a pdfmake document.
 * Pure and DOM-free, so it runs in a worker for the app and in Node for the tests.
 */
export function buildReport({ template: t, leads, people, segments, tasks, settings, now, generatedAt, applied, titlePath = '' }) {
  const ctx = { people: new Map(people.map((p) => [p.id, { ...p, name: clean(p.name) }])), segments: new Map(segments.map((s) => [s.id, { ...s, label: clean(s.label || s.name) }])), companies: new Map() }
  for (const l of leads) if (l.companyKey && !ctx.companies.has(l.companyKey)) ctx.companies.set(l.companyKey, clean(l.company))
  const tidy = (rows) => rows.map((r) => ({ ...r, label: clean(r.label) }))
  const [pw, ph] = PAGE[t.orientation]
  const W = pw - MARGIN.x * 2
  const wide = t.orientation === 'landscape'
  const team = people.map((p) => personStats(leads, tasks, p, now)).filter((s) => s.total).sort((a, b) => b.converted - a.converted || b.replied - a.replied || b.connected - a.connected)
  const toc = []
  const filterLine = applied.length ? applied.map(clean).join('  ·  ') : 'None, all leads included'

  /* ---------- building blocks ---------- */

  const heading = (text, sub, { id, level = 1 } = {}) => {
    if (id) toc.push({ id, text, level })
    return { stack: [{ text, style: 'h2', id }, ...(sub ? [{ text: sub, style: 'sub' }] : [])], margin: [0, 0, 0, 10], headlineLevel: 1 }
  }
  const block = (key, sub, body, title = SECTION_LABEL[key]) => ({ stack: [heading(title, sub, { id: `s-${key}` }), ...body], unbreakable: true, margin: [0, 0, 0, 26] })
  const none = (text) => ({ text, color: INK3, margin: [0, 2, 0, 6] })
  const grid = {
    hLineWidth: (i, n) => (i === 0 || i === n.table.body.length ? 0 : 0.6), vLineWidth: () => 0, hLineColor: () => LINE,
    paddingLeft: (i) => (i ? 6 : 8), paddingRight: () => 6, paddingTop: () => 5.5, paddingBottom: () => 5.5, fillColor: (i) => (i === 0 ? '#f1f1ec' : null)
  }
  const table = (cols, rows) => ({
    layout: grid,
    table: {
      headerRows: 1, dontBreakRows: true, keepWithHeaderRows: 1, widths: cols.map((c) => c.w),
      body: [cols.map((c) => ({ text: c.h, style: 'th', alignment: c.r ? 'right' : 'left' })), ...rows.map((r) => r.map((v, i) => (v && typeof v === 'object' ? { alignment: cols[i].r ? 'right' : 'left', ...v } : { text: v === '' || v == null ? '–' : v, alignment: cols[i].r ? 'right' : 'left', color: v === '' || v == null ? INK3 : INK })))]
    }
  })
  const limited = (all) => {
    const rows = all.slice(0, t.rowLimit)
    return { rows, note: all.length > rows.length ? `Showing the first ${fmtNum(rows.length)} of ${fmtNum(all.length)}. Raise the row limit to include more.` : `${fmtNum(all.length)} ${all.length === 1 ? 'row' : 'rows'}` }
  }
  const status = (l) => ({ text: STATUS_BY_VALUE[l.status]?.short ?? clean(l.status), color: TONES[STATUS_BY_VALUE[l.status]?.tone] ?? INK, bold: true })
  const action = (l) => ({ text: l.nextAction, color: TONES[NEXT_ACTIONS.find((n) => n.value === l.nextAction)?.tone] ?? INK })
  const contact = (l) => {
    const url = safeUrl(l.linkedin1) || safeUrl(l.linkedin2), name = soft(l.contact1 || l.contact2)
    if (!url) return name ? { text: name } : ''
    return { text: [name ? `${name}  ` : '', { text: isLinkedIn(url) ? 'LinkedIn' : 'Source', link: url, color: ACCENT, decoration: 'underline', decorationColor: '#b9b5f5' }] }
  }
  const company = (l, extra) => ({ stack: [{ text: soft(l.company) || 'Unnamed company', bold: true }, ...(extra ? [{ text: extra, color: INK3, fontSize: 7.5 }] : [])] })
  const owner = (l) => ctx.people.get(l.ownerId)?.name ?? { text: 'Unassigned', color: INK3 }
  const due = (l) => (l.nextFollowUp ? { text: [fmtDate(l.nextFollowUp), l.daysOverdue ? { text: `\n${l.daysOverdue} ${l.daysOverdue === 1 ? 'day' : 'days'} late`, color: TONES.rose, bold: true, fontSize: 7.5 } : ''] } : '')

  const kpiGrid = (list, per = 4) => {
    const cells = list.map((k) => ({ stack: [{ text: k.label, color: INK2, fontSize: 8.5 }, { text: fmtNum(k.value), font: 'Jakarta', bold: true, fontSize: 20, color: k.tone ? TONES[k.tone] : INK, margin: [0, 2, 0, 1] }, { text: k.sub, color: INK3, fontSize: 7.5 }], margin: [2, 3, 2, 3] }))
    const body = []
    for (let i = 0; i < cells.length; i += per) { const row = cells.slice(i, i + per); while (row.length < per) row.push({ text: '' }); body.push(row) }
    return { table: { widths: Array(per).fill('*'), body, dontBreakRows: true }, layout: { hLineWidth: () => 0.7, vLineWidth: () => 0.7, hLineColor: () => LINE, vLineColor: () => LINE, paddingLeft: () => 9, paddingRight: () => 6, paddingTop: () => 7, paddingBottom: () => 7 } }
  }
  const bars = (rows, dim, w = W) => chart(C.barsOption(rows, T, { pdf: true, total: leads.length, dim }), w, Math.max(60, rows.length * 19 + 6))
  const topNote = (all, n, noun) => (all.length > n ? `Largest ${n} of ${fmtNum(all.length)} ${noun}` : `${fmtNum(all.length)} ${noun}`)

  /* ---------- sections ---------- */

  const S = {
    insights: () => {
      const facts = insights(leads, ctx, { now, people: people.filter((p) => p.active), tasks })
      const dot = { good: '#1f9d55', warn: '#c98407', info: ACCENT }
      return block('insights', 'Calculated from the leads in this report', facts.length ? [{ stack: facts.map((f) => ({ columns: [{ width: 14, canvas: [{ type: 'ellipse', x: 4, y: 6, r1: 2.6, r2: 2.6, color: dot[f.tone] }] }, { width: '*', text: clean(f.text) }], margin: [0, 0, 0, 7] })) }] : [none('There is not enough data here to say anything useful.')])
    },
    kpis: () => block('kpis', null, [kpiGrid(kpis(leads, now))]),
    funnel: () => block('funnel', 'Leads that reached each stage or went further', [chart(C.funnelOption(funnel(leads), T, { pdf: true }), W, 190)]),
    status: () => { const r = statusRows(leads); return block('status', 'Where every lead stands', r.length ? [chart(C.donutOption(r, T, { pdf: true }), Math.min(W, 520), 190)] : [none('No leads in this report.')]) },
    segments: () => { const r = segmentComparison(leads, ctx); return block('segments', 'Leads that reached each stage, by tab', r.length ? [chart(C.segmentOption(r, T, { pdf: true }), W, 215)] : [none('No leads in this report.')]) },
    segmentTable: () => {
      const r = segmentComparison(leads, ctx)
      return block('segmentTable', null, [table([{ h: 'Segment', w: '*' }, ...['Leads', 'Companies', 'Contacted', 'Connected', 'Converted', 'Overdue'].map((h) => ({ h, w: 'auto', r: true }))],
        r.map((s) => [{ text: s.label, bold: true }, fmtNum(s.count), fmtNum(s.companies), `${fmtNum(s.stages.Contacted)} (${fmtPct(s.stages.Contacted, s.count)})`, `${fmtNum(s.stages.Connected)} (${fmtPct(s.stages.Connected, s.stages.Contacted)})`, fmtNum(s.stages.Converted), fmtNum(s.overdue)])),
      { text: 'Contacted is a share of leads. Connected is a share of contacted leads.', color: INK3, fontSize: 7.5, margin: [0, 6, 0, 0] }])
    },
    sectors: () => { const r = sectorTree(leads, ctx, 24); return block('sectors', `Size shows leads, deeper colour shows a higher share contacted. ${topNote(Array(r.total), r.rows.length, 'sectors')}`, r.rows.length ? [chart(C.treemapOption(tidy(r.rows), T, { pdf: true }), W, 235)] : [none('No sectors in this report.')]) },
    breakdown: () => { const d = DIMS[t.breakdown] ? t.breakdown : 'sector', all = tidy(countBy(leads, d, ctx, { ordered: ['segment', 'status', 'month'].includes(d) })), r = all.slice(0, 20); return block('breakdown', topNote(all, r.length, DIMS[d].plural), r.length ? [bars(r, d)] : [none('No leads in this report.')], `Leads by ${DIMS[d].label.toLowerCase()}`) },
    activity: () => { const h = heatmap(leads, now); return block('activity', `Leads with dated activity per day, ${fmtDate(h.start)} to ${fmtDate(h.end)}`, h.data.length ? [chart(C.heatmapOption(h, T, { pdf: true }), W, wide ? 130 : 105)] : [none('No dated activity in this report.')]) },
    team: () => block('team', 'Ranked by conversions, then replies, then connections', team.length ? [table([{ h: 'Person', w: '*' }, ...['Leads', 'Open', 'Contacted', 'Connected', 'Replied', 'Converted', 'Overdue', 'Active, 7 days'].map((h) => ({ h, w: 'auto', r: true }))],
      team.slice(0, 30).map((s) => [{ text: ctx.people.get(s.person.id).name, bold: true }, fmtNum(s.total), fmtNum(s.open), fmtNum(s.contacted), fmtNum(s.connected), fmtNum(s.replied), fmtNum(s.converted), { text: fmtNum(s.overdue), color: s.overdue ? TONES.rose : INK }, fmtNum(s.last7)]))] : [none('Nobody owns a lead in this report yet.')]),
    workload: () => { const r = [...team].sort((a, b) => b.open - a.open).slice(0, 16).map((s) => ({ ...s, person: ctx.people.get(s.person.id) })); return block('workload', 'Open leads per person', r.length ? [chart(C.workloadOption(r, T, { pdf: true }), W, Math.max(90, r.length * 24 + 50))] : [none('Nobody owns a lead in this report yet.')]) },
    countries: () => { const all = tidy(countBy(leads, 'country', ctx, { includeEmpty: false })), r = all.slice(0, 15); return block('countries', `Read from “Country:” in notes. ${topNote(all, r.length, 'countries')}`, r.length ? [bars(r, 'country')] : [none('No countries are noted for these leads.')]) },
    roles: () => { const r = countBy(leads, 'roleGroup', ctx); return block('roles', 'From designation or mapped role', r.length ? [bars(r, 'roleGroup')] : [none('No leads in this report.')]) },
    followups: () => {
      const all = leads.filter((l) => l.daysOverdue || l.nextAction === 'Follow up now' || l.nextAction === 'Reply to them' || (l.nextFollowUp && l.signals.some((s) => s === 'Due today' || s === 'Due in 7 days')))
        .sort((a, b) => (b.daysOverdue ?? 0) - (a.daysOverdue ?? 0) || (a.nextFollowUp ?? '9999').localeCompare(b.nextFollowUp ?? '9999'))
      const { rows, note } = limited(all)
      return [heading('Follow-up action list', `Overdue, due within 7 days, or waiting for a reply. ${note}`, { id: 's-followups' }), rows.length ? {
        ...table([{ h: 'Company', w: wide ? '*' : '*' }, { h: 'Contact', w: wide ? 130 : 105 }, { h: 'Status', w: wide ? 84 : 66 }, { h: 'Due', w: wide ? 70 : 62 }, { h: 'Next action', w: wide ? 86 : 70 }, { h: 'Owner', w: wide ? 86 : 62 }, ...(wide ? [{ h: 'Last activity', w: 64 }] : [])],
          rows.map((l) => [company(l, [ctx.segments.get(l.segmentId)?.label, soft(l.sector)].filter(Boolean).join(' · ')), contact(l), status(l), due(l), action(l), owner(l), ...(wide ? [l.lastActivity ? fmtDate(l.lastActivity) : ''] : [])])), margin: [0, 0, 0, 26]
      } : { ...none('Nothing needs a follow-up right now.'), margin: [0, 0, 0, 26] }]
    },
    tasks: () => {
      const all = tasks.filter((k) => !k.done), names = new Map(leads.map((l) => [l.id, l.company])), { rows, note } = limited(all)
      return [heading('Open tasks', all.length ? note : null, { id: 's-tasks' }), rows.length ? { ...table([{ h: 'Task', w: '*' }, { h: 'Lead', w: 130 }, { h: 'Owner', w: 90 }, { h: 'Priority', w: 50 }, { h: 'Due', w: 66 }], rows.map((k) => [{ text: soft(k.title), bold: true }, soft(names.get(k.leadId)), owner(k), k.priority, k.due ? { text: fmtDate(k.due), color: k.due < now ? TONES.rose : INK } : ''])), margin: [0, 0, 0, 26] } : { ...none('No open tasks.'), margin: [0, 0, 0, 26] }]
    },
    leads: () => {
      const { rows, note } = limited(leads)
      return [heading('Lead list', note, { id: 's-leads' }), rows.length ? { ...table([{ h: 'Company', w: '*' }, { h: 'Contact', w: wide ? 140 : 108 }, ...(wide ? [{ h: 'Designation', w: 110 }] : []), { h: 'Status', w: wide ? 84 : 68 }, { h: 'Next action', w: wide ? 84 : 72 }, { h: 'Owner', w: wide ? 86 : 66 }], rows.map((l) => [company(l, [ctx.segments.get(l.segmentId)?.label, soft(l.sector)].filter(Boolean).join(' · ')), contact(l), ...(wide ? [soft(l.designation)] : []), status(l), action(l), owner(l)])), margin: [0, 0, 0, 26] } : { ...none('No leads in this report.'), margin: [0, 0, 0, 26] }]
    }
  }

  /* ---------- appendix: exactly one page per group ---------- */

  function appendix(dim) {
    const LIMIT = 60, all = tidy(countBy(leads, dim, ctx, { ordered: dim === 'segment' })), groups = all.slice(0, LIMIT)
    return groups.map((g, i) => {
      const own = leads.filter((l) => (DIMS[dim].get(l) ?? '') === g.value)
      const top = [...own].filter((l) => !l.signals.includes('Closed')).sort((a, b) => (b.daysOverdue ?? -1) - (a.daysOverdue ?? -1) || b.stage - a.stage).slice(0, wide ? 3 : 12)
      const half = (W - 24) / 2
      return {
        pageBreak: 'before', stack: [
          { text: `${DIMS[dim].label} ${i + 1} of ${groups.length}${all.length > LIMIT ? ` (largest ${LIMIT} of ${all.length})` : ''}`, color: INK3, fontSize: 8.5, margin: [0, 0, 0, 3] },
          heading(g.label, `${fmtNum(own.length)} leads, ${fmtNum(uniqueCompanies(own))} unique companies`, { id: `a-${i}`, level: 2 }),
          kpiGrid(kpis(own, now).filter((k) => ['contacted', 'connected', 'converted', 'overdue'].includes(k.key))),
          { columns: [{ width: half, stack: [{ text: 'Funnel', style: 'h3' }, chart(C.funnelOption(funnel(own), T, { pdf: true }), half, 158)] }, { width: half, stack: [{ text: 'Status', style: 'h3' }, chart(C.barsOption(statusRows(own), T, { pdf: true, dim: 'status' }), half, 158)] }], columnGap: 24, margin: [0, 16, 0, 14] },
          { text: 'Next to act on', style: 'h3' },
          top.length ? table([{ h: 'Company', w: '*' }, { h: 'Contact', w: wide ? 170 : 125 }, { h: 'Status', w: 82 }, { h: 'Due', w: 72 }, { h: 'Next action', w: 82 }], top.map((l) => [{ text: cut(soft(l.company) || 'Unnamed company', wide ? 40 : 24), bold: true }, contact({ ...l, contact1: cut(l.contact1 || l.contact2 || '', 18) }), status(l), l.nextFollowUp ? { text: fmtDate(l.nextFollowUp), color: l.daysOverdue ? TONES.rose : INK } : '', action(l)])) : none('No open leads in this group.')
        ]
      }
    })
  }

  /* ---------- cover and assembly ---------- */

  const title = clean(t.title) || 'Report', brand = clean(settings.workspace)
  const hasCover = t.sections.includes('cover')
  const split = Math.round(ph * (wide ? 0.5 : 0.46))
  const logo = settings.logo ? { image: settings.logo, fit: [150, 44] } : { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#4f46e5"/><path d="M10 22.5V9.5l12 13v-13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>', width: 40, height: 40 }
  const cover = () => ({
    stack: [
      { absolutePosition: { x: 56, y: 56 }, ...logo },
      { absolutePosition: { x: 56, y: split - 128 }, table: { widths: [pw - 112], heights: [104], body: [[{ stack: [{ text: cut(title, 70), font: 'Jakarta', bold: true, fontSize: title.length > 34 ? 26 : 34, color: '#ffffff', lineHeight: 1.1 }, { text: cut(clean(t.subtitle) || brand, 110), color: '#c3c8e4', fontSize: 12.5, margin: [0, 9, 0, 0] }] }]] }, layout: 'noBorders' },
      { absolutePosition: { x: 56, y: split + 40 }, columns: [['Leads', fmtNum(leads.length)], ['Unique companies', fmtNum(uniqueCompanies(leads))], ['Contacted', fmtPct(leads.filter((l) => l.stage >= 2).length, leads.length)], ['Converted', fmtNum(leads.filter((l) => l.stage >= 6).length)]].map(([k, v]) => ({ width: (pw - 112) / 4, stack: [{ text: v, font: 'Jakarta', bold: true, fontSize: 24, color: INK }, { text: k, color: INK2, fontSize: 9.5 }] })) },
      { absolutePosition: { x: 56, y: split + (wide ? 116 : 130) }, table: { widths: [92, pw - 112 - 104], body: [['Prepared by', brand], ['Generated', fmtDateTime(generatedAt)], ...(titlePath ? [['Drill level', clean(titlePath)]] : []), ['Applied filters', cut(filterLine, 420)]].map(([a, b]) => [{ text: a, color: INK3 }, { text: b, color: INK }]) }, layout: { hLineWidth: (i, n) => (i && i < n.table.body.length ? 0.6 : 0), vLineWidth: () => 0, hLineColor: () => LINE, paddingLeft: () => 0, paddingTop: () => 7, paddingBottom: () => 7 } },
      { text: ' ', fontSize: 1 }
    ]
  })

  const keys = t.sections.filter((k) => S[k])
  const main = keys.flatMap((k) => S[k]())
  const extra = t.appendix ? appendix(t.appendix) : []
  const contents = t.sections.includes('toc') ? {
    stack: [{ text: 'Contents', style: 'h2', margin: [0, 0, 0, 12] },
      ...toc.map((e) => ({ columns: [{ width: '*', text: e.text, linkToDestination: e.id, color: e.level === 1 ? INK : INK2, bold: e.level === 1 }, { width: 40, pageReference: e.id, alignment: 'right', color: INK2, linkToDestination: e.id }], margin: [e.level === 1 ? 0 : 14, 0, 0, e.level === 1 ? 8 : 6] }))]
  } : null

  const content = []
  if (hasCover) content.push(cover())
  if (contents) content.push(content.length ? { ...contents, pageBreak: 'before' } : contents)
  if (main.length) { if (content.length) main[0] = { ...main[0], pageBreak: 'before' }; content.push(...main) }
  // A trailing margin that spills over the page edge would leave a blank page before the appendix.
  if (main.length && extra.length && content.at(-1).margin) content[content.length - 1] = { ...content.at(-1), margin: [0, 0, 0, 0] }
  if (extra.length) { if (!content.length) delete extra[0].pageBreak; content.push(...extra) }
  if (!content.length) content.push(none('This report has no sections. Add at least one to see it here.'))
  // Space after the very last block could spill onto a page of its own.
  const tail = content.at(-1)
  if (tail.margin) tail.margin = [tail.margin[0], tail.margin[1], tail.margin[2], 0]

  const doc = {
    pageSize: 'A4', pageOrientation: t.orientation, pageMargins: [MARGIN.x, MARGIN.top, MARGIN.x, MARGIN.bottom],
    info: { title, author: brand, creator: 'Northlead' },
    defaultStyle: { font: 'Inter', fontSize: 9.5, color: INK, lineHeight: 1.25 },
    styles: { h2: { font: 'Jakarta', bold: true, fontSize: 15, color: INK }, h3: { bold: true, fontSize: 9.5, color: INK2, margin: [0, 0, 0, 7] }, sub: { color: INK2, fontSize: 8.8, margin: [0, 2, 0, 0] }, th: { bold: true, fontSize: 8, color: INK2 } },
    background: (page) => (hasCover && page === 1 ? { canvas: [{ type: 'rect', x: 0, y: 0, w: pw, h: split, color: INK }, { type: 'rect', x: 0, y: split, w: pw, h: ph - split, color: '#ffffff' }, { type: 'rect', x: 0, y: split, w: pw, h: 4, color: ACCENT }] } : null),
    header: (page) => (hasCover && page === 1 ? null : { margin: [MARGIN.x, 26, MARGIN.x, 0], stack: [{ columns: [{ text: brand, bold: true, fontSize: 8, color: INK }, { text: cut(title, 80), alignment: 'right', fontSize: 8, color: INK2 }] }, { canvas: [{ type: 'line', x1: 0, y1: 6, x2: W, y2: 6, lineWidth: 0.6, lineColor: LINE }] }] }),
    footer: (page, pages) => (hasCover && page === 1 ? null : { margin: [MARGIN.x, 14, MARGIN.x, 0], columns: [{ width: '*', text: `Applied filters: ${cut(filterLine, wide ? 140 : 84)}`, fontSize: 7.5, color: INK3 }, { width: 170, text: `${fmtDate(now)}   ·   Page ${page} of ${pages}`, alignment: 'right', fontSize: 7.5, color: INK3 }] }),
    // Never leave a heading alone at the foot of a page.
    pageBreakBefore: (node, q) => node.headlineLevel === 1 && !node.pageBreak && node.startPosition?.top > ph - MARGIN.bottom - 120 && (Array.isArray(q) ? q : q?.getFollowingNodesOnPage?.() ?? []).length < 4,
    content
  }
  return doc
}
