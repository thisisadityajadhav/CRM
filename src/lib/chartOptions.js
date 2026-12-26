import { fmtNum, fmtPct, statusColor } from './metrics.js'
import { fmtDate, MONTHS } from './dates.js'

/*
 * Pure option builders shared by the screen and the PDF, so both draw the same chart.
 * Every datum carries `conds`: the exact conditions behind it, used for drill-down and "View records".
 */
const base = {
  light: {
    dark: false, ink: '#151b36', ink2: '#545b75', ink3: '#747a91', line: '#ecebe6', surface: '#ffffff', track: '#f3f3ef',
    accent: '#4f46e5', warn: '#d9486a', lo: '#e4e2fc', hi: '#4f46e5',
    ramp: ['#c4c1f7', '#a9a4f3', '#8a83ee', '#6b63e8', '#4f46e5', '#3f37c4', '#2c277f'],
    heat: ['#e4e2fc', '#b9b4f6', '#8a83ee', '#5b52e6', '#372fae']
  },
  dark: {
    dark: true, ink: '#eceef7', ink2: '#b0b6cc', ink3: '#8d94ae', line: '#272d44', surface: '#171b2c', track: '#20263b',
    accent: '#8a84f8', warn: '#ea6f8b', lo: '#2c2b5c', hi: '#7a73f2',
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
  tooltip: { backgroundColor: T.surface, borderColor: T.line, borderWidth: 1, padding: [10, 12], textStyle: { color: T.ink, fontSize: 12.5 }, extraCssText: 'border-radius:10px;box-shadow:0 8px 28px -8px rgb(10 14 32 / .28);' }
})

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const tip = (T, title, rows) => `<div style="font-weight:600;margin-bottom:4px;max-width:260px;white-space:normal">${esc(title)}</div>${rows.map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:20px;color:${T.ink2}"><span>${esc(k)}</span><b style="color:${T.ink};font-variant-numeric:tabular-nums">${esc(v)}</b></div>`).join('')}<div style="color:${T.ink3};font-size:11px;margin-top:6px">Click to drill down, right-click for more</div>`
const tooltip = (T, fn) => ({ trigger: 'item', confine: true, formatter: fn })
const anim = (pdf) => (pdf ? { animation: false } : { animationDuration: 650, animationEasing: 'cubicOut', animationDurationUpdate: 350 })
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
      data: rows.map((r, i) => ({ value: r.count, conds: r.conds, name: r.label, itemStyle: { color: T.ramp[i], borderRadius: 5 } })),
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
    title: { text: fmtNum(sum), subtext: 'leads', left: pdf ? '29%' : 'center', top: 'middle', textAlign: pdf ? 'center' : undefined, itemGap: 0, textStyle: { fontSize: 24, fontWeight: 700, color: T.ink, fontFamily: T.font }, subtextStyle: { fontSize: 12, color: T.ink3, fontFamily: T.font } },
    legend: pdf ? { orient: 'vertical', right: 0, top: 'middle', itemGap: 9, selectedMode: false, formatter: (n) => { const r = rows.find((x) => x.label === n); return `${n}   ${fmtNum(r.count)}  (${fmtPct(r.count, sum)})` } } : { show: false },
    series: [{
      type: 'pie', radius: ['64%', '90%'], center: pdf ? ['30%', '50%'] : ['50%', '50%'], label: { show: false }, cursor: 'pointer',
      itemStyle: { borderColor: T.surface, borderWidth: 2, borderRadius: 4 }, emphasis: { scaleSize: 4 },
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
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => cut(r.label, pdf ? 34 : 28)), axisLabel: { color: T.ink, margin: 12, fontSize: 12.5, interval: 0 } },
    series: [{
      type: 'bar', barMaxWidth: 16, barMinHeight: 2, cursor: 'pointer', itemStyle: { borderRadius: [0, 4, 4, 0] },
      data: rows.map((r) => ({ value: r.count, name: r.label, conds: r.conds ?? [{ dim, value: r.value }], itemStyle: { color: r.value === '' ? T.ink3 : T.accent, opacity: r.value === '' ? 0.55 : 1 } })),
      label: { show: true, position: 'right', color: T.ink2, fontSize: 12, fontWeight: 500, fontFamily: T.font, formatter: (p) => fmtNum(p.value) }
    }]
  }
}

export function segmentOption(rows, T, { pdf } = {}) {
  const stages = ['Contacted', 'Connected', 'Replied / In progress', 'Converted']
  const colors = [T.ramp[0], T.ramp[2], T.ramp[4], T.ramp[6]]
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => { const s = rows[p.dataIndex]; return tip(T, `${s.label}: ${p.seriesName}`, [['Leads', fmtNum(p.value)], ['Of segment', fmtPct(p.value, s.count)], ['Segment total', fmtNum(s.count)]]) }),
    legend: { top: 0, left: 0, selectedMode: !pdf },
    grid: { left: 0, right: 8, top: 42, bottom: 0, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    xAxis: { type: 'category', data: rows.map((r) => r.label), axisLabel: { width: pdf ? 84 : 110, overflow: 'break', lineHeight: 15, interval: 0, margin: 12 } },
    yAxis: { type: 'value', minInterval: 1, splitNumber: 4 },
    series: stages.map((st, i) => ({
      name: st, type: 'bar', barMaxWidth: 20, barGap: '12%', cursor: 'pointer', itemStyle: { color: colors[i], borderRadius: [4, 4, 0, 0] },
      data: rows.map((r) => ({ value: r.stages[st], name: r.label, conds: [{ dim: 'segment', value: r.value }, { dim: 'stage', value: st }] }))
    }))
  }
}

/** Tile size = leads, tile colour = share already contacted. */
export function treemapOption(rows, T, { pdf } = {}) {
  return {
    ...anim(pdf), tooltip: tooltip(T, (p) => { const r = p.data?.row; return r ? tip(T, r.label, [['Leads', fmtNum(r.count)], ['Contacted', `${fmtNum(r.contacted)} (${fmtPct(r.contacted, r.count)})`]]) : '' }),
    series: [{
      type: 'treemap', left: 0, right: 0, top: 0, bottom: 0, roam: false, nodeClick: false, breadcrumb: { show: false }, cursor: 'pointer',
      itemStyle: { borderColor: T.surface, borderWidth: 0, gapWidth: 3, borderRadius: 6 }, emphasis: { itemStyle: { borderColor: T.ink }, label: { show: true } },
      data: rows.map((r) => {
        const t = r.count ? r.contacted / r.count : 0
        const fill = mix(T.lo, T.hi, t), light = T.dark ? true : t > 0.62
        return { name: r.label, value: r.count, conds: r.conds, row: r, itemStyle: { color: fill }, label: { color: light ? '#ffffff' : '#151b36' } }
      }),
      label: { show: true, position: 'insideTopLeft', padding: [3, 2], fontSize: 12.5, lineHeight: 17, fontFamily: T.font, overflow: 'truncate', formatter: (p) => `${p.name}\n${fmtNum(p.value)}` }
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
