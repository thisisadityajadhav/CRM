<script setup>
import { computed, ref } from 'vue'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { fmtDateTime } from '../lib/dates.js'
import EmptyState from '../components/EmptyState.vue'
const data = useData(), ui = useUi()
const q = ref(''), page = ref(1), SIZE = 50
const rows = computed(() => { const s = q.value.trim().toLowerCase(); return s ? data.log.filter((r) => [r.name, r.field, r.old, r.new, r.action].join('\n').toLowerCase().includes(s)) : data.log })
const shown = computed(() => rows.value.slice((page.value - 1) * SIZE, page.value * SIZE))
</script>
<template>
  <div class="page">
    <header class="page-head"><div><h1>Change log</h1><p class="num">{{ rows.length.toLocaleString() }} {{ rows.length === 1 ? 'change' : 'changes' }} on this device, newest first</p></div><el-input v-model="q" clearable placeholder="Search changes" aria-label="Search changes" style="width: 260px" @input="page = 1"><template #prefix><el-icon><ISearch /></el-icon></template></el-input></header>
    <div class="card"><EmptyState v-if="!rows.length" icon="Tickets" title="No changes yet" text="Every edit is recorded here with the field, the old value, the new value and the time." />
      <div v-else class="scroll"><table><thead><tr><th>Time</th><th>Record</th><th>Field</th><th>Old value</th><th>New value</th><th>Action</th></tr></thead><tbody><tr v-for="r in shown" :key="r.id"><td class="num muted nw">{{ fmtDateTime(r.ts) }}</td><td><button v-if="r.c === 'leads' && data.leadById.has(r.entityId)" class="link clip v" @click="ui.openLead(r.entityId)">{{ r.name }}</button><div v-else class="clip v">{{ r.name || '–' }}</div></td><td class="nw">{{ r.field }}</td><td><div class="clip v muted" :title="r.old">{{ r.old || '–' }}</div></td><td><div class="clip v" :title="r.new">{{ r.new || '–' }}</div></td><td><div class="clip v faint" :title="r.action">{{ r.action }}</div></td></tr></tbody></table></div>
      <footer v-if="rows.length > SIZE" class="row" style="justify-content: flex-end; padding: 10px 14px; border-top: 1px solid var(--line)"><el-pagination v-model:current-page="page" background size="small" layout="prev, pager, next" :pager-count="5" :page-size="SIZE" :total="rows.length" /></footer></div>
  </div>
</template>
<style scoped>table { width: 100%; border-collapse: collapse; font-size: 13.5px; } th { text-align: left; font-size: 12.5px; font-weight: 600; color: var(--ink-2); background: var(--surface-2); } th, td { padding: 9px 14px; border-bottom: 1px solid var(--line); } .v { max-width: 220px; display: block; } .nw { white-space: nowrap; }</style>
