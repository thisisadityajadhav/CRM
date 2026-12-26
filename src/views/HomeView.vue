<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { fmtNum, fmtPct, funnel, heatmap, insights, kpis, leadFlow, personStats, progressMix, sectorTree, segmentComparison, statusColor, statusRows, weeklyTrend } from '../lib/metrics.js'
import { countBy, DIMS, uniqueCompanies } from '../lib/dims.js'
import { fmtDate } from '../lib/dates.js'
import * as C from '../lib/chartOptions.js'
import Workspace from '../components/Workspace.vue'
import KpiCard from '../components/KpiCard.vue'
import ChartCard from '../components/ChartCard.vue'
import LeadTable from '../components/LeadTable.vue'
import PersonAvatar from '../components/PersonAvatar.vue'
import ImportView from './ImportView.vue'
const data = useData(), ui = useUi(), x = useExplore(), router = useRouter()
const leads = computed(() => x.visible)
const cards = computed(() => kpis(leads.value, data.now))
const fun = computed(() => funnel(leads.value))
const status = computed(() => statusRows(leads.value))
const segs = computed(() => segmentComparison(leads.value, data.ctx))
const tree = computed(() => sectorTree(leads.value, data.ctx))
const heat = computed(() => heatmap(leads.value, data.now))
const facts = computed(() => insights(leads.value, data.ctx, { now: data.now, people: data.activePeople, tasks: data.tasks }))
const stats = computed(() => data.people.map((p) => personStats(leads.value, data.tasks, p, data.now)).filter((s) => s.total))
const board = computed(() => [...stats.value].sort((a, b) => b.converted - a.converted || b.replied - a.replied || b.connected - a.connected))
const load = computed(() => [...stats.value].sort((a, b) => b.open - a.open).slice(0, 12))
const TOP = 12
const bars = (dim, opts) => { const all = countBy(leads.value, dim, data.ctx, opts); return { all: all.map((r) => ({ ...r, conds: [{ dim, value: r.value }] })), top: all.slice(0, opts?.top ?? TOP) } }
const explorer = computed(() => { const all = progressMix(leads.value, x.nextDim, data.ctx, { ordered: ['segment', 'status', 'connection', 'nextAction', 'month'].includes(x.nextDim) }); return { all, top: all.slice(0, 15) } })
const flow = computed(() => leadFlow(leads.value, data.ctx)), trend = computed(() => weeklyTrend(leads.value, data.now))
const country = computed(() => { const b = bars('country', { includeEmpty: false }); return { ...b, none: leads.value.filter((l) => !l.countries.length).length } })
const roles = computed(() => bars('roleGroup'))
const h = (...lists) => Math.max(250, ...lists.map((r) => r.length * 29 + 6))
const cut = (b, noun) => (b.all.length > b.top.length ? `Largest ${b.top.length} of ${fmtNum(b.all.length)} ${noun}` : '')
const opt = (fn) => computed(fn)
const oFunnel = opt(() => { const r = fun.value; return (T) => C.pipelineOption(r, T) }), oDonut = opt(() => { const r = status.value; return (T) => C.donutOption(r, T) })
const oExplore = opt(() => { const r = explorer.value.top; return (T) => C.progressOption(r, T) })
const oSeg = opt(() => { const r = segs.value; return (T) => C.matrixOption(r, T) }), oTree = opt(() => { const r = tree.value.rows; return (T) => C.treemapOption(r, T) })
const oHeat = opt(() => { const r = heat.value; return (T) => C.heatmapOption(r, T) }), oLoad = opt(() => { const r = load.value; return (T) => C.workloadOption(r, T) })
const oCountry = opt(() => { const r = country.value.top, n = leads.value.length; return (T) => C.barsOption(r, T, { total: n, dim: 'country' }) }), oRole = opt(() => { const r = roles.value.top, n = leads.value.length; return (T) => C.barsOption(r, T, { total: n, dim: 'roleGroup' }) })
const oFlow = opt(() => { const r = flow.value; return (T) => C.flowOption(r, T) }), oTrend = opt(() => { const r = trend.value; return (T) => C.trendOption(r, T) })
const trendRows = computed(() => trend.value.map((w) => ({ label: `Week of ${fmtDate(w.week)}`, count: w.active, conds: [{ dim: 'week', value: w.week }] })).reverse())
const segRows = computed(() => segs.value.flatMap((s) => Object.entries(s.stages).map(([st, count]) => ({ label: `${s.label}: ${st}`, count, conds: [{ dim: 'segment', value: s.value }, { dim: 'stage', value: st }] }))))
const heatRows = computed(() => [...heat.value.data].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, count]) => ({ label: fmtDate(d), count, conds: [{ dim: 'day', value: d }] })))
const loadRows = computed(() => load.value.map((s) => ({ label: s.person.name, count: s.open, conds: [{ dim: 'owner', value: s.person.id }, { dim: 'signal', value: 'Open' }] })))
const own = (id, stage) => [{ dim: 'owner', value: id }, { dim: 'stage', value: stage }]
const COLS = ['company', 'contact1', 'status', 'owner', 'nextFollowUp', 'nextAction', 'segment', 'sector']
const TONE = { good: 'IStarFilled', warn: 'IWarningFilled', info: 'IDataLine' }
</script>
<template>
  <ImportView v-if="!data.leads.length" first />
  <Workspace v-else title="Home" :sub="`${fmtNum(leads.length)} leads, ${fmtNum(uniqueCompanies(leads))} unique companies · ${fmtDate(data.now)}`">
    <div class="kpis"><KpiCard v-for="k in cards" :key="k.key" :kpi="k" /></div>
    <section v-if="x.path.length" class="stack" style="gap: 12px"><div class="row between"><h2>Leads in {{ x.path.at(-1).label }}</h2><button class="link" @click="router.push('/leads')">Open in Leads</button></div><LeadTable :leads="leads" local :page-size="10" :columns="COLS" /></section>
    <div class="grid">
      <ChartCard class="c12" title="Pipeline" sub="Leads that reached each stage. Percentages compare with the stage before" :build="oFunnel" :rows="fun" :height="270" />
      <ChartCard class="c7" :title="`By ${DIMS[x.nextDim].label.toLowerCase()}`" :sub="cut(explorer, DIMS[x.nextDim].plural) || 'Click a bar or a name to go one level deeper'" :build="oExplore" :rows="explorer.all" :height="Math.max(230, explorer.top.length * (explorer.top.length < 7 ? 44 : 30) + 34)" />
      <ChartCard class="c5" title="Status" sub="Where every lead stands today" :build="oDonut" :rows="status" :height="210">
        <template #side="{ menu }"><div class="legend"><button v-for="s in status" :key="s.value" @click="x.drill(s)" @contextmenu.prevent="menu(s, $event)"><i :style="{ background: statusColor(s.value, ui.dark) }" /><span class="clip grow">{{ s.label }}</span><b class="num">{{ fmtNum(s.count) }}</b></button></div></template>
      </ChartCard>
      <ChartCard class="c8" title="Lead flow" sub="From segment, to progress so far, to the next action" :build="oFlow" :rows="flow.links" :height="380" />
      <section class="card pad c4 facts"><h3>What stands out</h3><ul><li v-for="(f, i) in facts.slice(0, 7)" :key="i"><el-icon :class="f.tone"><component :is="TONE[f.tone]" /></el-icon><button v-if="f.ids?.length" @click="x.records({ ids: f.ids, label: f.text })">{{ f.text }}</button><span v-else>{{ f.text }}</span></li></ul><p v-if="!facts.length" class="faint">Nothing to report for this view.</p></section>
      <ChartCard class="c6" title="Sectors" :sub="`Size shows leads, deeper colour a higher share contacted${tree.total > tree.rows.length ? `. Largest ${tree.rows.length} of ${tree.total}` : ''}`" :build="oTree" :rows="tree.rows" :height="330" />
      <ChartCard class="c6" title="Segments compared" sub="Share of each tab that reached a stage, with the number of leads" :build="oSeg" :rows="segRows" :height="330" />
      <ChartCard class="c6" title="Weekly outreach" sub="Leads per week, from dated notes and logged activity" :build="oTrend" :rows="trendRows" :height="210" empty="No dated activity yet" empty-text="Dates in your notes, such as “Request sent on 12/03/2026”, appear here." />
      <ChartCard class="c6" title="Activity calendar" :sub="`Leads with activity per day, ${fmtDate(heat.start)} to ${fmtDate(heat.end)}`" :build="oHeat" :rows="heatRows" :height="210" empty="No dated activity yet" empty-text="Dates in your notes, such as “Request sent on 12/03/2026”, appear here." />
      <ChartCard class="c7" title="Team leaderboard" sub="Ranked by conversions, then replies, then connections" :rows="board.map((s) => ({ label: s.person.name, count: s.total, conds: [{ dim: 'owner', value: s.person.id }] }))" :height="300" empty="No leads assigned yet" empty-text="Assign a tab or a filtered view to someone and their results show up here.">
        <template #empty><el-button @click="router.push('/team')">Open team</el-button></template>
        <div class="scroll"><table class="lb"><thead><tr><th>Person</th><th>Contacted</th><th>Connected</th><th>Replied</th><th>Converted</th><th>Today</th></tr></thead><tbody><tr v-for="s in board.slice(0, 10)" :key="s.person.id"><td><button class="link" @click="router.push(`/team/${s.person.id}`)"><PersonAvatar :id="s.person.id" name /></button></td><td v-for="[k, st] in [['contacted', 'Contacted'], ['connected', 'Connected'], ['replied', 'Replied / In progress'], ['converted', 'Converted']]" :key="k"><button class="num cell" @click="x.drill({ conds: own(s.person.id, st) })">{{ fmtNum(s[k]) }}<span v-if="k !== 'contacted'" class="faint small"> {{ fmtPct(s[k], s.contacted) }}</span></button></td><td class="num">{{ s.today }}<span v-if="s.person.dailyTarget" class="faint"> / {{ s.person.dailyTarget }}</span></td></tr></tbody></table></div>
      </ChartCard>
      <ChartCard class="c5" title="Workload" sub="Open leads per person" :build="oLoad" :rows="loadRows" :height="Math.max(160, load.length * 34 + 60)" empty="No workload yet" empty-text="Nobody owns a lead in this view." />
      <ChartCard class="c6" title="Target countries" :sub="country.all.length ? `Read from “Country:” in notes. ${fmtNum(country.none)} leads have none` : 'Read from “Country:” in notes'" :build="oCountry" :rows="country.all" :height="h(country.top, roles.top)" empty="No countries noted" empty-text="Add “Country: UAE” to a lead’s notes to see it here." />
      <ChartCard class="c6" title="Role groups" sub="From designation or mapped role" :build="oRole" :rows="roles.all" :height="h(country.top, roles.top)" />
    </div>
    <template v-if="!x.path.length"><div class="row between"><h2>Leads in this view</h2><button class="link" @click="router.push('/leads')">Open in Leads</button></div><LeadTable :leads="leads" local :page-size="10" :columns="COLS" /></template>
  </Workspace>
</template>
<style scoped>
.lb td .faint { margin-left: 6px; }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; } @media (max-width: 1180px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } } @media (max-width: 460px) { .kpis { gap: 10px; } }
.legend { flex: 0 0 47%; min-width: 0; display: grid; } .legend button { display: flex; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 7px; font-size: 13px; width: 100%; } .legend button:hover { background: var(--hover); } .legend i { width: 9px; height: 9px; border-radius: 3px; flex: none; }
.facts ul { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 12px; } .facts li { display: flex; gap: 10px; line-height: 1.5; } .facts li button:hover { text-decoration: underline; text-decoration-color: var(--line-strong); text-underline-offset: 3px; } .facts .el-icon { margin-top: 3px; font-size: 15px; } .good { color: var(--green-ink); } .warn { color: var(--amber-ink); } .info { color: var(--accent); }
.lb { width: 100%; border-collapse: collapse; } .lb th { text-align: right; font-size: 12px; font-weight: 600; color: var(--ink-3); padding: 0 8px 8px; } .lb th:first-child, .lb td:first-child { text-align: left; padding-left: 0; } .lb td { text-align: right; padding: 7px 8px; border-top: 1px solid var(--line); white-space: nowrap; } .cell { font-weight: 600; padding: 3px 6px; border-radius: 6px; } .cell:hover { background: var(--hover); } .cell .small { font-weight: 400; }
</style>
