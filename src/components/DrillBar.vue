<script setup>
/** Where you are in the data, and the next level down. On the Leads page it also lists the groups to open. */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useExplore } from '../stores/explore.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { DIMS, DRILL_BY } from '../lib/dims.js'
import { fmtNum, progressMix } from '../lib/metrics.js'
const props = defineProps({ buckets: Boolean })
const x = useExplore(), data = useData(), ui = useUi(), route = useRoute(), router = useRouter()
const by = computed({ get: () => x.nextDim, set: (v) => { x.drillBy = v } })
const MAX = 40
const groups = computed(() => (props.buckets && !['lead', 'company'].includes(x.nextDim) ? progressMix(x.visible, x.nextDim, data.ctx, { ordered: ['segment', 'status', 'connection', 'nextAction', 'month'].includes(x.nextDim) }) : []))
const reached = (g) => (g.count ? ((g.count - g.mix[0]) / g.count) * 100 : 0)
const menu = (g, e) => { ui.menu = { conds: g.conds, label: g.label, count: g.count, x: e.clientX, y: e.clientY } }
</script>
<template>
  <div class="card drill" aria-label="Drill-down">
    <div class="line">
      <nav class="row wrap grow crumbs" aria-label="Breadcrumb">
        <button class="crumb" :class="{ last: !x.path.length }" @click="x.goto(0)">All leads</button>
        <template v-for="(c, i) in x.path" :key="i"><el-icon class="faint"><IArrowRight /></el-icon><button class="crumb" :class="{ last: i === x.path.length - 1 }" :aria-current="i === x.path.length - 1 ? 'true' : undefined" @click="x.goto(i + 1)">{{ c.label }}</button></template>
        <span class="faint small num">{{ fmtNum(x.visible.length) }} of {{ fmtNum(data.leads.length) }}</span>
      </nav>
      <div class="row wrap by">
        <span class="muted small lbl">Drill by</span>
        <el-select v-model="by" style="width: 168px" size="small" aria-label="Drill by"><el-option v-for="d in DRILL_BY" :key="d" :value="d" :label="DIMS[d].label" /></el-select>
        <el-button size="small" :disabled="!x.path.length" @click="x.back()"><el-icon><IBack /></el-icon><span>Back</span></el-button>
        <el-button size="small" :disabled="!x.path.length && !x.drillBy" @click="x.reset()">Reset</el-button>
        <el-button v-if="route.name !== 'leads'" size="small" type="primary" @click="router.push('/leads')"><el-icon><ITickets /></el-icon><span>{{ x.active ? `List these ${fmtNum(x.visible.length)}` : 'List leads' }}</span></el-button>
      </div>
    </div>
    <div v-if="groups.length > 1" class="groups scroll" role="group" :aria-label="`Open a ${DIMS[x.nextDim].label.toLowerCase()}`">
      <button v-for="g in groups.slice(0, MAX)" :key="g.value" class="g" :title="`${g.label}: ${fmtNum(g.count)} leads, ${Math.round(reached(g))}% contacted`" @click="x.drill(g)" @contextmenu.prevent="menu(g, $event)"><span class="clip">{{ g.label }}</span><b class="num">{{ fmtNum(g.count) }}</b><i><u :style="{ width: reached(g) + '%' }" /></i></button>
      <span v-if="groups.length > MAX" class="faint small more">{{ groups.length - MAX }} more. Use the filters to find them</span>
    </div>
  </div>
</template>
<style scoped>
.drill { padding: 8px 10px 8px 14px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.line { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.lbl { white-space: nowrap; }
.crumbs { gap: 4px; min-width: 200px; }
.crumb { padding: 3px 8px; border-radius: 8px; color: var(--ink-2); font-weight: 500; font-size: 13.5px; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.crumb:hover { background: var(--hover); color: var(--ink); }
.crumb.last { color: var(--ink); font-weight: 650; }
.crumbs > .faint.small { margin-left: 6px; }
.groups { display: flex; gap: 8px; padding: 2px 0 6px; margin-left: -4px; }
.g { flex: none; width: 148px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px 8px; padding: 9px 12px 10px; border-radius: 12px; background: var(--field); border: 1px solid var(--line); font-size: 13px; transition: background var(--ease), border-color var(--ease); }
.g:hover { background: var(--field-on); border-color: var(--accent-line); } .g b { font-weight: 650; }
.g i { grid-column: span 2; height: 4px; border-radius: 4px; background: var(--track); overflow: hidden; } .g u { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, var(--accent-2), var(--accent)); }
.more { flex: none; align-self: center; padding: 0 12px; }
@media (max-width: 480px) { .by .lbl { width: 100%; } .by .el-select { flex: 1; width: auto !important; } }
</style>
