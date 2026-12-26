<script setup>
import { computed } from 'vue'
import { useExplore } from '../stores/explore.js'
import { qualityChecks, qualityScore } from '../lib/quality.js'
import { fmtNum, fmtPct } from '../lib/metrics.js'
import Workspace from '../components/Workspace.vue'
import EmptyState from '../components/EmptyState.vue'
const x = useExplore()
const checks = computed(() => qualityChecks(x.visible)), score = computed(() => qualityScore(x.visible, checks.value))
const found = computed(() => checks.value.filter((c) => c.count)), clean = computed(() => checks.value.filter((c) => !c.count))
const TONE = { high: ['rose', 'Fix first'], medium: ['amber', 'Worth fixing'], low: ['slate', 'Minor'] }
</script>
<template>
  <Workspace :assignable="false" title="Data Quality" :sub="score == null ? 'No leads in this view' : `${score}% of leads have no important gaps`" :drill="false">
    <div v-if="!x.visible.length" class="card"><EmptyState icon="CircleCheck" title="Nothing to check yet" text="Import a workbook, or remove a filter." /></div>
    <template v-else>
      <div class="card pad"><div class="row" style="gap: 20px"><b class="num big">{{ score }}%</b><div class="grow"><p class="strong">Complete enough to work on</p><p class="muted small">Leads with none of the “Fix first” or “Worth fixing” issues below.</p><el-progress :percentage="score" :show-text="false" :stroke-width="7" style="margin-top: 10px" /></div></div></div>
      <div class="card list"><button v-for="c in found" :key="c.key" class="q row" @click="x.records({ ids: c.ids, label: c.label })"><span class="tag" :style="{ background: `var(--${TONE[c.severity][0]}-bg)`, color: `var(--${TONE[c.severity][0]}-ink)` }">{{ TONE[c.severity][1] }}</span><span class="grow"><span class="strong">{{ c.label }}</span><span class="muted small d">{{ c.help }}</span></span><span class="num"><b>{{ fmtNum(c.count) }}</b> <span class="faint small">{{ fmtPct(c.count, x.visible.length) }}</span></span><el-icon class="faint"><IArrowRight /></el-icon></button></div>
      <p v-if="clean.length" class="faint small"><el-icon style="vertical-align: -2px"><ICircleCheck /></el-icon> No issues with: {{ clean.map((c) => c.label.toLowerCase()).join(', ') }}.</p>
    </template>
  </Workspace>
</template>
<style scoped>.big { font: 700 40px/1 var(--head); letter-spacing: -0.03em; } .q { width: 100%; padding: 14px 20px; gap: 16px; transition: background var(--ease); } .q:hover { background: var(--surface-2); } .d { display: block; } .tag { font-size: 12px; font-weight: 600; border-radius: 7px; padding: 2px 9px; width: 96px; text-align: center; flex: none; } @media (max-width: 560px) { .tag { display: none; } }</style>
