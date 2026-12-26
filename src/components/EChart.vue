<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as echarts from 'echarts'
import { chartTheme, chartTokens } from '../lib/chartOptions.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'

const props = defineProps({ build: { type: Function, required: true }, height: { type: Number, default: 280 }, label: { type: String, default: 'Chart' } })
const ui = useUi(), x = useExplore()
const el = ref(), chart = shallowRef()
for (const dark of [false, true]) echarts.registerTheme(dark ? 'northlead-dark' : 'northlead', chartTheme(chartTokens(dark)))

let ro, touch = false, press
const option = shallowRef(null)
function datum(p) {
  // The name beside a bar works like the bar itself.
  const d = p?.componentType === 'yAxis' ? option.value.series[0].data[p.dataIndex ?? option.value.yAxis.data.indexOf(p.value)] : p?.data
  if (!d?.conds) return null
  const v = d.value ?? p.value
  return { conds: d.conds, label: x.labelOf(d.conds), count: d.total ?? d.count ?? (Array.isArray(v) ? v[1] : v) }
}
const show = (opt, how) => { option.value = opt; chart.value.setOption(opt, how) }
const openMenu = (d, e) => { chart.value.dispatchAction({ type: 'hideTip' }); ui.menu = { ...d, x: e.clientX, y: e.clientY } }

function draw() {
  chart.value?.dispose()
  const c = echarts.init(el.value, ui.dark ? 'northlead-dark' : 'northlead', { renderer: 'canvas' })
  chart.value = c
  show(props.build(chartTokens(ui.dark)))
  c.on('click', (p) => {
    const d = datum(p)
    if (!d) return
    // A finger has no right button, so a tap opens the menu instead.
    if (touch) openMenu(d, press)
    else x.drill(d)
  })
  c.on('contextmenu', (p) => { const d = datum(p), e = p.event?.event; e?.preventDefault(); if (d) openMenu(d, e.clientX ? e : press) })
}
onMounted(async () => {
  await document.fonts?.load?.('500 12px "Inter Variable"').catch(() => {})
  if (!el.value) return
  draw()
  ro = new ResizeObserver(() => chart.value?.resize())
  ro.observe(el.value)
})
watch(() => ui.dark, draw)
watch(() => props.build, (b) => { if (chart.value) show(b(chartTokens(ui.dark)), { notMerge: true }) })
onBeforeUnmount(() => { ro?.disconnect(); chart.value?.dispose() })
defineExpose({ image: () => chart.value.getDataURL({ pixelRatio: 3, backgroundColor: chartTokens(ui.dark).surface }) })
</script>
<template>
  <div ref="el" role="img" :aria-label="label" :style="{ height: height + 'px', width: '100%' }" @pointerdown.capture="(e) => { touch = e.pointerType !== 'mouse'; press = { clientX: e.clientX, clientY: e.clientY } }" @contextmenu.prevent />
</template>
