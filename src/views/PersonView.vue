<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useData } from '../stores/data.js'
import { useExplore } from '../stores/explore.js'
import { fmtNum, funnel, personStats, statusRows } from '../lib/metrics.js'
import * as C from '../lib/chartOptions.js'
import Workspace from '../components/Workspace.vue'
import KpiCard from '../components/KpiCard.vue'
import ChartCard from '../components/ChartCard.vue'
import LeadTable from '../components/LeadTable.vue'
import TaskRow from '../components/TaskRow.vue'
import PersonAvatar from '../components/PersonAvatar.vue'
import EmptyState from '../components/EmptyState.vue'
const data = useData(), x = useExplore(), route = useRoute(), router = useRouter()
const p = computed(() => data.ctx.people.get(route.params.id))
const s = computed(() => p.value && personStats(x.visible, data.tasks, p.value, data.now))
const mine = (dim, value) => [{ dim: 'owner', value: p.value.id }, { dim, value }]
const cards = computed(() => [
  { key: 'open', label: 'Open leads', value: s.value.open, conds: mine('signal', 'Open'), sub: `${fmtNum(s.value.total)} assigned in total`, icon: 'Collection' },
  { key: 'late', label: 'Overdue follow-ups', value: s.value.overdue, conds: mine('signal', 'Overdue'), sub: `${s.value.lateTasks} overdue tasks`, icon: 'AlarmClock', tone: s.value.overdue ? 'rose' : null },
  { key: 'reply', label: 'Replied / in progress', value: s.value.replied, conds: mine('stage', 'Replied / In progress'), sub: `${fmtNum(s.value.connected)} connected`, icon: 'ChatLineRound' },
  { key: 'won', label: 'Converted', value: s.value.converted, conds: mine('stage', 'Converted'), sub: `of ${fmtNum(s.value.contacted)} contacted`, icon: 'Trophy' }
])
const withOwner = (rows) => rows.map((r) => ({ ...r, conds: [{ dim: 'owner', value: p.value.id }, ...r.conds] }))
const fun = computed(() => withOwner(funnel(s.value.leads))), st = computed(() => withOwner(statusRows(s.value.leads)))
const oF = computed(() => { const r = fun.value; return (T) => C.funnelOption(r, T) }), oS = computed(() => { const r = st.value.map((k) => ({ ...k })); return (T) => C.barsOption(r, T) })
const late = computed(() => s.value.leads.filter((l) => l.daysOverdue).sort((a, b) => b.daysOverdue - a.daysOverdue)), won = computed(() => s.value.leads.filter((l) => l.status === 'Converted'))
const tasks = computed(() => data.tasks.filter((t) => t.ownerId === p.value.id && !t.done))
function all() { x.show({ owner: { in: [p.value.id], ex: [] } }); router.push('/leads') }
const COLS = ['company', 'contact1', 'status', 'nextFollowUp', 'nextAction', 'segment', 'sector']
</script>
<template>
  <div v-if="!p" class="page"><div class="card"><EmptyState icon="Avatar" title="Person not found"><el-button @click="router.push('/team')">Back to team</el-button></EmptyState></div></div>
  <Workspace v-else :assignable="false" :title="p.name" :sub="[p.role, p.email, p.active ? '' : 'Deactivated', p.dailyTarget ? `${s.today} of ${p.dailyTarget} today` : ''].filter(Boolean).join(' · ')">
    <template #actions><div class="row"><PersonAvatar :id="p.id" :size="40" /><el-button @click="all">Open their leads</el-button></div></template>
    <div class="kpis"><KpiCard v-for="k in cards" :key="k.key" :kpi="k" /></div>
    <div class="grid"><ChartCard class="c7" title="Funnel" sub="Leads that reached each stage or went further" :build="oF" :rows="fun" :height="290" empty="No leads assigned yet" empty-text="Assign some from the Leads page." /><ChartCard class="c5" title="Status" sub="Current status of assigned leads" :build="oS" :rows="st" :height="Math.max(140, st.length * 30)" /></div>
    <h2>Overdue follow-ups <span class="faint num">{{ fmtNum(late.length) }}</span></h2>
    <LeadTable v-if="late.length" :leads="late" local :page-size="10" :columns="COLS" /><div v-else class="card"><EmptyState small icon="CircleCheck" title="Nothing overdue" /></div>
    <h2>Conversions <span class="faint num">{{ fmtNum(won.length) }}</span></h2>
    <LeadTable v-if="won.length" :leads="won" local :page-size="10" :columns="COLS" /><div v-else class="card"><EmptyState small icon="Trophy" title="No conversions yet" /></div>
    <h2>Open tasks <span class="faint num">{{ tasks.length }}</span></h2>
    <div class="card pad"><div v-if="tasks.length" class="list"><TaskRow v-for="t in tasks" :key="t.id" :task="t" /></div><EmptyState v-else small icon="Finished" title="No open tasks" /></div>
  </Workspace>
</template>
<style scoped>.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; } @media (max-width: 1180px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }</style>
