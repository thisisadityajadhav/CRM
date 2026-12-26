<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { fmtNum } from '../lib/metrics.js'
import { fmtDate } from '../lib/dates.js'
const props = defineProps({ kpi: { type: Object, required: true } })
const ui = useUi(), x = useExplore()

const shown = ref(0)
let raf
watch(() => props.kpi.value, (to) => {
  cancelAnimationFrame(raf)
  const from = shown.value, t0 = performance.now()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { shown.value = to; return }
  const step = (t) => { const p = Math.min(1, (t - t0) / 650); shown.value = Math.round(from + (to - from) * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(step) }
  raf = requestAnimationFrame(step)
}, { immediate: true })
onBeforeUnmount(() => cancelAnimationFrame(raf))

const spark = computed(() => {
  const h = props.kpi.history
  if (!h) return null
  const max = Math.max(...h.map((p) => p.count)), pts = h.map((p, i) => [2 + (i * 76) / (h.length - 1), 24 - (p.count / max) * 20])
  return { area: 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + 'L78 28L2 28Z', line: 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L'), end: pts.at(-1), title: `${props.kpi.historyLabel}, since ${fmtDate(h[0].week)}` }
})
const datum = computed(() => ({ conds: props.kpi.conds, label: props.kpi.label }))
const open = () => (props.kpi.conds.length ? x.drill(datum.value) : x.records(datum.value))
const menu = (e) => { const r = e.currentTarget.getBoundingClientRect(); ui.menu = { ...datum.value, count: props.kpi.value, x: e.clientX || r.left, y: e.clientY || r.bottom } }
</script>
<template>
  <div class="card kpi">
    <button class="hit" :aria-label="`${kpi.label}: ${fmtNum(kpi.value)}. ${kpi.sub}`" @click="open" @contextmenu.prevent="menu">
      <span class="top"><el-icon><component :is="'I' + kpi.icon" /></el-icon>{{ kpi.label }}</span>
      <span class="mid"><b class="num" :style="kpi.tone ? { color: `var(--${kpi.tone}-ink)` } : null">{{ fmtNum(shown) }}</b>
        <svg v-if="spark" width="80" height="28" viewBox="0 0 80 28" aria-hidden="true"><title>{{ spark.title }}</title><path :d="spark.area" fill="var(--accent-soft)" /><path :d="spark.line" fill="none" stroke="var(--accent)" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" /><circle :cx="spark.end[0]" :cy="spark.end[1]" r="2.5" fill="var(--accent)" /></svg>
      </span>
      <span class="sub num">{{ kpi.sub }}</span>
    </button>
    <button class="icon-btn s dots" :aria-label="`Options for ${kpi.label}`" @click="menu"><el-icon><IMoreFilled /></el-icon></button>
  </div>
</template>
<style scoped>
.kpi { position: relative; transition: border-color var(--ease), box-shadow var(--ease); }
.kpi:hover { border-color: var(--accent-line); box-shadow: var(--shadow-2); }
.hit { width: 100%; height: 100%; padding: 16px 20px; display: grid; gap: 8px; border-radius: var(--radius); }
.top { display: flex; align-items: center; gap: 7px; color: var(--ink-2); font-size: 13px; font-weight: 500; }
.top .el-icon { width: 28px; height: 28px; border-radius: 10px; background: var(--accent-soft); color: var(--accent-ink); font-size: 15px; } .top { gap: 9px; }
.mid { display: flex; justify-content: space-between; align-items: flex-end; gap: 8px; }
b { font: 700 32px/1.1 var(--head); letter-spacing: -0.03em; }
.sub { color: var(--ink-3); font-size: 12.5px; }
.dots { position: absolute; right: 8px; top: 10px; opacity: 0; }
.kpi:hover .dots, .dots:focus-visible { opacity: 1; }
@media (hover: none) { .dots { opacity: 1; } }
</style>
