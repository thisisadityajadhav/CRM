import { fmtNum, fmtPct, statusColor } from './metrics.js'
import { fmtDate, MONTHS } from './dates.js'
import { PROGRESS } from './dims.js'

/*
 * Pure option builders shared by the screen and the PDF, so both draw the same chart.
 * Every datum carries `conds`: the exact conditions behind it, used for drill-down and "View records".
 */
const base = {
  light: {
    dark: false, ink: '#151b36', ink2: '#545b75', ink3: '#646a84', line: '#e2e6f3', surface: '#fbfcff', track: '#e9ecf7',
    accent: '#4f46e5', warn: '#d9486a', lo: '#d5dcfb', hi: '#4338ca', bar: ['#8f8bf6', '#4f46e5'], glow: '#22a7c4',
    steps: ['#d3d9ea', '#bcc0fb', '#918ff4', '#665ce8', '#3b2fae', '#12a06b'],
    ramp: ['#c4c1f7', '#a9a4f3', '#8a83ee', '#6b63e8', '#4f46e5', '#3f37c4', '#2c277f'],
    heat: ['#e4e2fc', '#b9b4f6', '#8a83ee', '#5b52e6', '#372fae']
  },
  dark: {
    dark: true, ink: '#eceef7', ink2: '#b0b6cc', ink3: '#8d94ae', line: '#2b3357', surface: '#171d38', track: '#242b4b',
    accent: '#8a84f8', warn: '#ea6f8b', lo: '#262a58', hi: '#857df8', bar: ['#5a54c8', '#a29dff'], glow: '#4cc9e4',
    steps: ['#333b5e', '#4b4a97', '#6c66d8', '#938dff', '#c9c5ff', '#3ecf8e'],
    ramp: ['#3f3d80', '#504da0', '#625ec2', '#766fe0', '#8a84f8', '#aaa5fb', '#d0cdfe'],
    heat: ['#2c2b5c', '#45428c', '#625ec2', '#8a84f8', '#c3bffd']
  }
}
export const chartTokens = (dark, font = 'Inter Variable') => ({ ...base[dark ? 'dark' : 'light'], font })

/** The one ECharts theme used everywhere. */
export const chartTheme = (T) => ({
  color: [T.accent],
  textStyle: { fontFamily: T.font, color: T.ink2, fontSize: 12 },
  categoryAxis: { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: T.ink2, fontSize: 12 }, splitLine: { show: false } },
  valueAxis: { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: T.ink3, fontSize: 11 }, splitLine: { lineStyle: { color: T.line } } },
  legend: { textStyle: { color: T.ink2, fontSize: 12 }, icon: 'roundRect', itemWidth: 10, itemHeight: 10, itemGap: 16 },
  tooltip: { backgroundColor: T.dark ? 'rgba(23,29,56,.82)' : 'rgba(255,255,255,.82)', borderColor: T.line, borderWidth: 1, padding: [11, 14], textStyle: { color: T.ink, fontSize: 12.5 }, extraCssText: 'border-radius:14px;backdrop-filter:blur(18px) saturate(1.5);-webkit-backdrop-filter:blur(18px) saturate(1.5);box-shadow:0 16px 40px -12px rgb(20 24 70 / .32);' }
})

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const tip = (T, title, rows) => `<div style="font-weight:600;margin-bottom:4px;max-width:260px;white-space:normal">${esc(title)}</div>${rows.map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:20px;color:${T.ink2}"><span>${esc(k)}</span><b style="color:${T.ink};font-variant-numeric:tabular-nums">${esc(v)}</b></div>`).join('')}<div style="color:${T.ink3};font-size:11px;margin-top:6px">Click to drill down, right-click for more</div>`
const tooltip = (T, fn) => ({ trigger: 'item', confine: true, formatter: fn })
const anim = (pdf) => (pdf ? { animation: false } : { animationDuration: 650, animationEasing: 'cubicOut', animationDurationUpdate: 350 })
const grad = (a, b, vertical) => ({ type: 'linear', x: 0, y: 0, x2: vertical ? 0 : 1, y2: vertical ? 1 : 0, colorStops: [{ offset: 0, color: a }, { offset: 1, color: b }] })
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')

export function funnelOption(rows, T, { pdf } = {}) {
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => { const r = rows[p.dataIndex]; return tip(T, r.label, [['Leads', fmtNum(r.count)], ['Of all leads', `${r.ofAll}%`], ['Of previous stage', `${r.ofPrev}%`]]) + `<div style="color:${T.ink3};font-size:11px">${esc(r.hint)}</div>` }),
    grid: { left: 0, right: 104, top: 4, bottom: 4, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'value', show: false, max: Math.max(1, rows[0]?.count ?? 1) },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.label), axisLabel: { color: T.ink, fontSize: 12.5, margin: 14 } },
    series: [{
      type: 'bar', barWidth: '62%', showBackground: true, backgroundStyle: { color: T.track, borderRadius: 5 }, cursor: 'pointer',
      data: rows.map((r, i) => ({ value: r.count, conds: r.conds, name: r.label, itemStyle: { color: grad(T.ramp[Math.max(0, i - 1)], T.ramp[i]), borderRadius: 5 } })),
      label: {
        show: true, position: 'right', distance: 0, align: 'left',
        formatter: (p) => `{n|${fmtNum(p.value)}}{p|${p.dataIndex ? rows[p.dataIndex].ofAll + '%' : ''}}`,
        rich: { n: { color: T.ink, fontWeight: 600, fontSize: 13, padding: [0, 6, 0, 10], fontFamily: T.font }, p: { color: T.ink3, fontSize: 12, fontFamily: T.font } }
      },
      // Keep every value in one column at the right edge, clear of the bars.
      labelLayout: (p) => ({ y: p.rect.y + p.rect.height / 2, verticalAlign: 'middle', x: p.rect.x + (rows[p.dataIndex].count ? (p.rect.width / rows[p.dataIndex].count) * Math.max(1, rows[0].count) : 0) })
    }]
  }
}

export function donutOption(rows, T, { pdf, total } = {}) {
  const sum = total ?? rows.reduce((n, r) => n + r.count, 0)
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => tip(T, p.name, [['Leads', fmtNum(p.value)], ['Share', fmtPct(p.value, sum)]])),
    title: { text: fmtNum(sum), subtext: 'leads', left: pdf ? '29%' : 'center', top: 'middle', textAlign: pdf ? 'center' : undefined, itemGap: pdf ? 5 : 0, textStyle: { fontSize: 24, fontWeight: 700, color: T.ink, fontFamily: T.font }, subtextStyle: { fontSize: 12, color: T.ink3, fontFamily: T.font } },
    legend: pdf ? { orient: 'vertical', right: 0, top: 'middle', itemGap: 9, selectedMode: false, formatter: (n) => { const r = rows.find((x) => x.label === n); return `${n}   ${fmtNum(r.count)}  (${fmtPct(r.count, sum)})` } } : { show: false },
    series: [{
      type: 'pie', radius: ['70%', '94%'], padAngle: 1.5, center: pdf ? ['30%', '50%'] : ['50%', '50%'], label: { show: false }, cursor: 'pointer',
      itemStyle: { borderRadius: 6 }, emphasis: { scaleSize: 5 },
      data: rows.map((r) => ({ name: r.label, value: r.count, conds: r.conds, itemStyle: { color: statusColor(r.value, T.dark) } }))
    }]
  }
}

/** Horizontal bars for any dimension. One series, one colour. */
export function barsOption(rows, T, { pdf, total, dim } = {}) {
  const sum = total ?? rows.reduce((n, r) => n + r.count, 0)
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => tip(T, rows[p.dataIndex].label, [['Leads', fmtNum(p.value)], ['Share of view', fmtPct(p.value, sum)]])),
    grid: { left: 0, right: 48, top: 2, bottom: 2, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'value', show: false },
    yAxis: { type: 'category', inverse: true, triggerEvent: true, data: rows.map((r) => cut(r.label, pdf ? 34 : 28)), axisLabel: { color: T.ink, margin: 12, fontSize: 12.5, interval: 0 } },
    series: [{
      type: 'bar', barMaxWidth: 12, barMinHeight: 4, cursor: 'pointer', showBackground: true, backgroundStyle: { color: T.track, borderRadius: 6 },
      data: rows.map((r) => ({ value: r.count, name: r.label, conds: r.conds ?? [{ dim, value: r.value }], itemStyle: { borderRadius: 6, color: r.value === '' ? T.ink3 : grad(...T.bar), opacity: r.value === '' ? 0.55 : 1 } })),
      label: { show: true, position: 'right', color: T.ink, fontSize: 12, fontWeight: 600, fontFamily: T.font, formatter: (p) => fmtNum(p.value) }
    }]
  }
}

const SHORT = { 'Replied / In progress': 'Replied' }
/** The pipeline as one tapering stream. Height is proportional to leads at every stage. */
export function pipelineOption(rows, T, { pdf } = {}) {
  const top = pdf ? 46 : 62, max = Math.max(1, rows[0]?.count ?? 1), colors = T.ramp
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => { const r = rows[p.dataIndex]; return tip(T, r.label, [['Leads', fmtNum(r.count)], ['Of all leads', `${r.ofAll}%`], ['Of previous stage', `${r.ofPrev}%`]]) + `<div style="color:${T.ink3};font-size:11px">${esc(r.hint)}</div>` }),
    xAxis: { show: false, min: 0, max: 1 }, yAxis: { show: false, min: 0, max: 1 }, grid: { left: 0, right: 0, top: 0, bottom: 0 },
    series: [{
      type: 'custom', cursor: 'pointer', clip: false, data: rows.map((r) => ({ value: [0, r.count], name: r.label, conds: r.conds })),
      renderItem: (_, api) => {
        const i = _.dataIndex, W = api.getWidth(), H = api.getHeight(), w = W / rows.length
        const x0 = i * w, x1 = x0 + w, mid = top + (H - top) / 2, room = (H - top) / 2 - 6
        const half = (k) => Math.max(1.5, (rows[Math.min(k, rows.length - 1)].count / max) * room)
        // Level for the first part of the column, then easing into the next stage.
        const a = half(i), b = half(i + 1), flat = x0 + w * 0.42, c = flat + (x1 - flat) / 2
        const body = `M${x0} ${mid - a}L${flat} ${mid - a}C${c} ${mid - a} ${c} ${mid - b} ${x1} ${mid - b}L${x1} ${mid + b}C${c} ${mid + b} ${c} ${mid + a} ${flat} ${mid + a}L${x0} ${mid + a}Z`
        const text = (y, t, size, color, weight) => ({ type: 'text', silent: true, x: x0 + (i ? 12 : 0), y, style: { text: t, fill: color, font: `${weight} ${size}px ${pdf ? T.font : `"${T.font}"`}` } })
        return {
          type: 'group', children: [
            ...(pdf ? [] : [{ type: 'rect', shape: { x: x0, y: 0, width: w, height: H }, style: { fill: 'rgba(0,0,0,0)' }, emphasis: { style: { fill: T.dark ? 'rgba(255,255,255,.05)' : 'rgba(79,70,229,.05)' } } }]),
            { type: 'path', shape: { pathData: body }, style: { fill: grad(colors[i], colors[Math.min(i + 1, colors.length - 1)]) } },
            ...(i ? [{ type: 'line', silent: true, shape: { x1: x0, y1: 2, x2: x0, y2: H }, style: { stroke: T.dark ? '#3a4370' : '#cfd5ea', lineWidth: 1 } }] : []),
            text(2, SHORT[rows[i].label] ?? rows[i].label, pdf ? 11 : 12.5, T.ink2, 400),
            text(pdf ? 18 : 21, fmtNum(rows[i].count), pdf ? 17 : 22, T.ink, 600),
            ...(i ? [{ ...text(pdf ? 22 : 28, `${rows[i].ofPrev}%`, pdf ? 10 : 12, T.ink3, 400), x: x0 + 12 + fmtNum(rows[i].count).length * (pdf ? 10.5 : 13.6) + 7 }] : [])
          ]
        }
      }
    }]
  }
}

/** One bar per bucket, split by how far its leads have got. Clicking a bar or its name opens the bucket. */
export function progressOption(rows, T, { pdf } = {}) {
  const width = pdf ? 13 : 16
  return {
    ...anim(pdf),
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow', shadowStyle: { color: T.dark ? 'rgba(255,255,255,.05)' : 'rgba(79,70,229,.06)' } }, formatter: (ps) => { const r = rows[ps[0].dataIndex]; return tip(T, `${r.label}: ${fmtNum(r.count)}`, PROGRESS.map((k, i) => [k, `${fmtNum(r.mix[i])}  (${fmtPct(r.mix[i], r.count)})`]).filter((_, i) => r.mix[i])) } },
    legend: { top: 0, left: 0, selectedMode: false, itemGap: pdf ? 12 : 14, data: PROGRESS },
    grid: { left: 0, right: 48, top: 32, bottom: 0, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'value', show: false }, yAxis: { type: 'category', inverse: true, triggerEvent: true, data: rows.map((r) => cut(r.label, pdf ? 32 : 28)), axisLabel: { color: T.ink, margin: 12, fontSize: 12.5, interval: 0 } },
    series: [
      ...PROGRESS.map((name, i) => ({ name, type: 'bar', stack: 'a', barWidth: width, cursor: 'pointer', itemStyle: { color: T.steps[i] }, data: rows.map((r) => {
        const from = r.mix.findIndex((n) => n), to = r.mix.findLastIndex((n) => n)
        return { value: r.mix[i], name: r.label, conds: r.conds, total: r.count, itemStyle: { borderRadius: [from === i ? 5 : 0, to === i ? 5 : 0, to === i ? 5 : 0, from === i ? 5 : 0] } }
      }) })),
      { name: 'Total', type: 'bar', stack: 'a', silent: true, data: rows.map(() => 0), label: { show: true, position: 'right', distance: 8, color: T.ink, fontSize: 12.5, fontWeight: 600, fontFamily: T.font, formatter: (p) => fmtNum(rows[p.dataIndex].count) } }
    ]
  }
}

/** Share of each segment that reached a stage, so small and large tabs compare fairly. */
export function matrixOption(rows, T, { pdf } = {}) {
  const stages = ['Contacted', 'Connected', 'Replied / In progress', 'Converted']
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => { const { row, st } = p.data; return tip(T, `${row.label}: ${st}`, [['Leads', fmtNum(row.stages[st])], ['Of segment', fmtPct(row.stages[st], row.count)], ['Segment total', fmtNum(row.count)]]) }),
    visualMap: { show: false, min: 0, max: 87, inRange: { color: [T.track, T.hi] } },
    grid: { left: 0, right: 0, top: 26, bottom: 0, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'category', position: 'top', data: stages.map((s) => SHORT[s] ?? s), axisLabel: { interval: 0 } },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.label), axisLabel: { color: T.ink, margin: 14, width: pdf ? 130 : 136, overflow: 'break', lineHeight: 15, fontSize: 12.5 } },
    series: [{
      type: 'heatmap', cursor: 'pointer', itemStyle: { borderColor: T.surface, borderWidth: 4, borderRadius: 11 },
      data: rows.flatMap((row, y) => stages.map((st, x) => {
        const t = row.count ? row.stages[st] / row.count : 0
        return { value: [x, y, Math.round(t * 1000) / 10], row, st, name: row.label, count: row.stages[st], conds: [{ dim: 'segment', value: row.value }, { dim: 'stage', value: st }], label: { color: T.dark || t > 0.42 ? '#ffffff' : T.ink } }
      })),
      label: { show: true, fontFamily: T.font, formatter: (p) => `{a|${fmtPct(p.data.row.stages[p.data.st], p.data.row.count)}}  {b|${fmtNum(p.data.row.stages[p.data.st])}}`, rich: { a: { fontSize: 14, fontWeight: 600, fontFamily: T.font }, b: { fontSize: 11.5, fontFamily: T.font } } }
    }]
  }
}

/** Segment, then progress, then next action. Band width is the number of leads. */
export function flowOption(flow, T, { pdf } = {}) {
  const SEG = T.dark ? ['#8a84f8', '#4cc9e4', '#c78bf0', '#f0a35e', '#6fa8ff', '#e87fa8'] : ['#4f46e5', '#1b93b0', '#9b51d0', '#d07a1f', '#3b7de0', '#c94c7c']
  let s = 0
  const color = (n) => (n.dim === 'segment' ? SEG[s++ % SEG.length] : n.dim === 'progress' ? T.steps[PROGRESS.indexOf(n.value)] : ({ 'Follow up now': T.warn, 'Reply to them': '#12a06b' })[n.value] ?? T.ink3)
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => tip(T, p.dataType === 'edge' ? p.data.label.name : p.data.text, [['Leads', fmtNum(p.dataType === 'edge' ? p.data.value : p.data.count)]])),
    series: [{
      type: 'sankey', left: 0, right: pdf ? 128 : 150, top: 6, bottom: 6, nodeWidth: 10, nodeGap: pdf ? 11 : 14, draggable: false, layoutIterations: 48, cursor: 'pointer',
      emphasis: { focus: 'adjacency' }, itemStyle: { borderWidth: 0, borderRadius: 3 }, lineStyle: { color: 'source', opacity: T.dark ? 0.32 : 0.24, curveness: 0.5 },
      label: { color: T.ink, fontSize: pdf ? 11.5 : 12.5, fontFamily: T.font, distance: 8 },
      data: flow.nodes.map((n) => ({ name: n.id, text: n.label, count: n.count, depth: n.depth, conds: n.conds, itemStyle: { color: color(n) }, label: { formatter: `{t|${cut(n.label, 30)}}  {n|${fmtNum(n.count)}}`, rich: { t: { color: T.ink2, fontSize: pdf ? 11 : 12.5, fontFamily: T.font }, n: { color: T.ink, fontWeight: 600, fontSize: pdf ? 11 : 12.5, fontFamily: T.font } } } })),
      links: flow.links.map((l) => ({ source: l.source, target: l.target, value: l.count, count: l.count, conds: l.conds, label: { show: false, name: l.label } }))
    }]
  }
}

/** Weekly outreach, from dates in the notes and logged activity. */
export function trendOption(rows, T, { pdf } = {}) {
  const mk = (name, key, dim, color, fill) => ({
    name, type: 'line', smooth: 0.35, smoothMonotone: 'x', symbol: 'circle', symbolSize: pdf ? 4 : 7, showSymbol: true, cursor: 'pointer',
    lineStyle: { width: 2.5, color }, itemStyle: { color, borderColor: T.surface, borderWidth: 1.5 }, areaStyle: { color: grad(fill[0], fill[1], true) },
    data: rows.map((r) => ({ value: r[key], name, conds: [{ dim, value: r.week }] }))
  })
  const short = (d) => fmtDate(d).replace(/ \d{4}$/, '')
  return {
    ...anim(pdf), tooltip: { trigger: 'axis', confine: true, formatter: (ps) => { const r = rows[ps[0].dataIndex]; return tip(T, `Week of ${fmtDate(r.week)}`, [['Active leads', fmtNum(r.active)], ['First contacted', fmtNum(r.first)]]) } },
    legend: { top: 0, left: 0, selectedMode: false }, grid: { left: 0, right: 14, top: 40, bottom: 0, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'category', boundaryGap: false, data: rows.map((r) => short(r.week)), axisLabel: { color: T.ink3, fontSize: 11, hideOverlap: true, margin: 12 } }, yAxis: { type: 'value', minInterval: 1, splitNumber: 4 },
    series: [
      mk('Active leads', 'active', 'week', T.accent, T.dark ? ['rgba(138,132,248,.38)', 'rgba(138,132,248,0)'] : ['rgba(79,70,229,.26)', 'rgba(79,70,229,0)']),
      mk('First contacted', 'first', 'firstWeek', T.glow, T.dark ? ['rgba(76,201,228,.3)', 'rgba(76,201,228,0)'] : ['rgba(34,167,196,.24)', 'rgba(34,167,196,0)'])
    ]
  }
}

/** Tile size = leads, tile colour = share already contacted. */
export function treemapOption(rows, T, { pdf } = {}) {
  const rates = rows.map((r) => (r.count ? r.contacted / r.count : 0)), low = Math.min(...rates), span = Math.max(...rates) - low
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => { const r = p.data?.row; return r ? tip(T, r.label, [['Leads', fmtNum(r.count)], ['Contacted', `${fmtNum(r.contacted)} (${fmtPct(r.contacted, r.count)})`]]) : '' }),
    series: [{
      type: 'treemap', left: 0, right: 0, top: 0, bottom: 0, roam: false, nodeClick: false, breadcrumb: { show: false }, cursor: 'pointer',
      itemStyle: { borderColor: T.surface, borderWidth: 0, gapWidth: 4, borderRadius: 9 }, emphasis: { itemStyle: { borderColor: T.ink }, label: { show: true } },
      data: rows.map((r) => {
        // Colour spans the range actually present, so differences stay visible.
        const t = span ? ((r.count ? r.contacted / r.count : 0) - low) / span : 0.5
        const fill = mix(T.lo, T.hi, t), light = T.dark ? true : t > 0.45
        return { name: r.label, value: r.count, conds: r.conds, row: r, itemStyle: { color: fill }, label: { color: light ? '#ffffff' : '#151b36' } }
      }),
      label: { show: true, position: 'insideTopLeft', padding: [7, 8], fontSize: 12.5, lineHeight: 17, fontFamily: T.font, overflow: 'truncate', formatter: (p) => `${p.name}\n${fmtNum(p.value)}` }
    }]
  }
}

export function heatmapOption(h, T, { pdf, cell = 17 } = {}) {
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => tip(T, fmtDate(p.value[0]), [['Leads with activity', fmtNum(p.value[1])]])),
    visualMap: { type: 'continuous', show: false, min: 0, max: Math.max(1, h.max), inRange: { color: T.heat } },
    calendar: {
      left: 34, right: 4, top: 24, bottom: 4, cellSize: ['auto', pdf ? 'auto' : cell], range: [h.start, h.end], splitLine: { show: false },
      itemStyle: { color: T.track, borderColor: T.surface, borderWidth: 3 }, yearLabel: { show: false },
      monthLabel: { color: T.ink3, fontSize: 11, nameMap: MONTHS, fontFamily: T.font }, dayLabel: { color: T.ink3, fontSize: 11, firstDay: 1, nameMap: ['Sun', 'Mon', '', 'Wed', '', 'Fri', ''], fontFamily: T.font }
    },
    series: [{ type: 'heatmap', coordinateSystem: 'calendar', cursor: 'pointer', itemStyle: { borderRadius: 4 }, data: h.data.map(([d, n]) => ({ value: [d, n], name: fmtDate(d), conds: [{ dim: 'day', value: d }] })) }]
  }
}

/** Open leads per person, split into on track and overdue. */
export function workloadOption(stats, T, { pdf } = {}) {
  const name = (s) => cut(s.person.name, 22)
  const mk = (label, color, get, conds, last) => ({
    name: label, type: 'bar', stack: 'a', barMaxWidth: 18, cursor: 'pointer', itemStyle: { color, borderColor: T.surface, borderWidth: 1, borderRadius: last ? [0, 4, 4, 0] : 0 },
    data: stats.map((s) => ({ value: get(s), name: s.person.name, conds: conds(s) })),
    label: { show: true, position: 'inside', color: T.dark ? '#10122a' : '#ffffff', fontSize: 11, fontWeight: 600, fontFamily: T.font, formatter: (p) => (p.value ? fmtNum(p.value) : '') }, labelLayout: { hideOverlap: true }
  })
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => tip(T, p.name, [[p.seriesName, fmtNum(p.value)], ['All open leads', fmtNum(stats[p.dataIndex].open)]])),
    legend: { top: 0, left: 0, selectedMode: !pdf }, grid: { left: 0, right: 12, top: 34, bottom: 0, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'value', minInterval: 1, splitNumber: 4 }, yAxis: { type: 'category', inverse: true, data: stats.map(name), axisLabel: { color: T.ink, margin: 12, interval: 0 } },
    series: [
      mk('On track', T.accent, (s) => s.onTrack, (s) => [{ dim: 'owner', value: s.person.id }, { dim: 'signal', value: 'On track' }], false),
      mk('Overdue', T.warn, (s) => s.overdue, (s) => [{ dim: 'owner', value: s.person.id }, { dim: 'signal', value: 'Overdue' }], true)
    ]
  }
}
