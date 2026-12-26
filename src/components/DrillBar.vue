<script setup>
import { computed } from 'vue'
import { useExplore } from '../stores/explore.js'
import { useData } from '../stores/data.js'
import { DIMS, DRILL_BY } from '../lib/dims.js'
import { fmtNum } from '../lib/metrics.js'
const x = useExplore(), data = useData()
const by = computed({ get: () => x.nextDim, set: (v) => { x.drillBy = v } })
</script>
<template>
  <div class="card drill" aria-label="Drill-down">
    <nav class="row wrap grow crumbs" aria-label="Breadcrumb">
      <button class="crumb" :class="{ last: !x.path.length }" @click="x.goto(0)">All leads</button>
      <template v-for="(c, i) in x.path" :key="i"><el-icon class="faint"><IArrowRight /></el-icon><button class="crumb" :class="{ last: i === x.path.length - 1 }" :aria-current="i === x.path.length - 1 ? 'true' : undefined" @click="x.goto(i + 1)">{{ c.label }}</button></template>
      <span class="faint small num">{{ fmtNum(x.visible.length) }} of {{ fmtNum(data.leads.length) }}</span>
    </nav>
    <div class="row wrap by">
      <span class="muted small lbl">Drill by</span>
      <el-select v-model="by" style="width: 176px" size="small" aria-label="Drill by"><el-option v-for="d in DRILL_BY" :key="d" :value="d" :label="DIMS[d].label" /></el-select>
      <el-button size="small" :disabled="!x.path.length" @click="x.back()"><el-icon><IBack /></el-icon><span>Back</span></el-button>
      <el-button size="small" :disabled="!x.path.length && !x.drillBy" @click="x.reset()">Reset</el-button>
    </div>
  </div>
</template>
<style scoped>
.drill { display: flex; align-items: center; gap: 12px; padding: 8px 12px 8px 14px; flex-wrap: wrap; }
.lbl { white-space: nowrap; }
@media (max-width: 480px) { .by .lbl { width: 100%; } .by .el-select { flex: 1; width: auto !important; } }
.crumbs { gap: 4px; min-width: 200px; }
.crumb { padding: 3px 8px; border-radius: 7px; color: var(--ink-2); font-weight: 500; font-size: 13.5px; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.crumb:hover { background: var(--hover); color: var(--ink); }
.crumb.last { color: var(--ink); font-weight: 650; }
.crumbs > .faint.small { margin-left: 6px; }
</style>
