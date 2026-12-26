<script setup>
/** A titled chart with a table view, image download and one consistent empty state. */
import { computed, ref } from 'vue'
import { useSession } from '../stores/session.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { fmtNum } from '../lib/metrics.js'
import { saveDataUrl } from '../lib/files.js'
import EChart from './EChart.vue'
import EmptyState from './EmptyState.vue'

const props = defineProps({
  title: { type: String, required: true }, sub: { type: String, default: '' }, build: { type: Function, default: null }, height: { type: Number, default: 280 },
  rows: { type: Array, default: () => [] }, // [{ label, count, conds }] – the same numbers as a table
  empty: { type: String, default: 'No data in this view' }, emptyText: { type: String, default: 'Try removing a filter or going back a level.' }, noImage: Boolean
})
const session = useSession(), data = useData(), ui = useUi(), x = useExplore()
const table = ref(false), chart = ref()
const has = computed(() => props.rows.some((r) => r.count))
function download() {
  session.assertEdit()
  saveDataUrl(chart.value.image(), `${data.settings.workspace} - ${props.title}.png`)
}
const menu = (r, e) => { ui.menu = { conds: r.conds, label: x.labelOf(r.conds), count: r.count, x: e.clientX || e.target.getBoundingClientRect().left, y: e.clientY || e.target.getBoundingClientRect().bottom } }
</script>
<template>
  <section class="card pad chart-card">
    <header class="row">
      <div class="grow"><h3>{{ title }}</h3><p v-if="sub" class="muted small">{{ sub }}</p></div>
      <slot name="tools" />
      <template v-if="has">
        <el-tooltip :content="table ? 'Show chart' : 'Show as table'"><button class="icon-btn s" :aria-label="table ? `Show ${title} as a chart` : `Show ${title} as a table`" :aria-pressed="table" @click="table = !table"><el-icon><IHistogram v-if="table" /><ITickets v-else /></el-icon></button></el-tooltip>
        <el-tooltip v-if="session.mode === 'edit' && !noImage && !table && build" content="Download as image"><button class="icon-btn s" :aria-label="`Download ${title} as an image`" @click="download"><el-icon><IDownload /></el-icon></button></el-tooltip>
      </template>
    </header>
    <EmptyState v-if="!has" small icon="DataLine" :title="empty" :text="emptyText"><slot name="empty" /></EmptyState>
    <div v-else-if="table" class="scroll tbl" :style="{ maxHeight: Math.max(height, 220) + 'px' }">
      <button v-for="(r, i) in rows" :key="i" class="tr" @click="x.drill(r)" @contextmenu.prevent="menu(r, $event)"><span class="clip grow">{{ r.label }}</span><b class="num">{{ fmtNum(r.count) }}</b></button>
    </div>
    <slot v-else><div class="with-side"><EChart ref="chart" :build="build" :height="height" :label="`${title}. Use “Show as table” for a readable version.`" class="grow" /><slot name="side" :menu="menu" /></div></slot>
  </section>
</template>
<style scoped>
.chart-card { display: flex; flex-direction: column; gap: 16px; }
header { align-items: flex-start; min-height: 28px; }
.with-side { display: flex; gap: 20px; align-items: center; }
.tr { display: flex; width: 100%; gap: 12px; padding: 8px 10px; border-radius: 7px; border-bottom: 1px solid var(--line); }
.tr:hover { background: var(--hover); }
@media (max-width: 560px) { .with-side { flex-direction: column; align-items: stretch; } }
</style>
