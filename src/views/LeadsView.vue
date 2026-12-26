<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { useSession } from '../stores/session.js'
import { uniqueCompanies } from '../lib/dims.js'
import { fmtNum } from '../lib/metrics.js'
import Workspace from '../components/Workspace.vue'
import LeadTable from '../components/LeadTable.vue'
import LeadBoard from '../components/LeadBoard.vue'
import LeadCalendar from '../components/LeadCalendar.vue'
import ColumnChooser from '../components/ColumnChooser.vue'
import BulkBar from '../components/BulkBar.vue'
import EmptyState from '../components/EmptyState.vue'
const data = useData(), ui = useUi(), x = useExplore(), session = useSession(), route = useRoute(), router = useRouter()
const as = computed({ get: () => ({ board: 'board', calendar: 'calendar' })[route.query.as] ?? 'table', set: (v) => router.replace({ query: v === 'table' ? {} : { as: v } }) })
const title = computed(() => {
  if (x.path.length) return x.path.at(-1).label
  const v = data.views.find((k) => k.id === x.activeView)
  if (v) return v.name
  const seg = x.filter.facets.segment?.in ?? [], own = x.filter.facets.owner?.in ?? []
  if (seg.length === 1) return data.segmentName(seg[0])
  if (own.length === 1) return own[0] === '' ? 'Unassigned' : own[0] === ui.prefs.meId ? 'My leads' : `${data.ctx.people.get(own[0])?.name}’s leads`
  return 'All Leads'
})
const tasks = computed(() => { const ids = new Set(x.visible.map((l) => l.id)); return data.tasks.filter((t) => (t.leadId ? ids.has(t.leadId) : !x.active)) })
watch(as, () => { x.selected = new Set() })
</script>
<template>
  <Workspace :title="title" :sub="`${fmtNum(x.visible.length)} lead${x.visible.length === 1 ? '' : 's'}, ${fmtNum(uniqueCompanies(x.visible))} unique companies`" buckets>
    <template #actions><div class="row wrap"><ColumnChooser v-if="as === 'table'" /><el-segmented v-model="as" :options="[{ label: 'Table', value: 'table' }, { label: 'Board', value: 'board' }, { label: 'Calendar', value: 'calendar' }]" aria-label="View as" /></div></template>
    <template #tools><el-button v-if="session.mode === 'edit' && data.leads.length" @click="ui.exporter = { scope: x.selected.size ? 'selected' : 'view' }"><el-icon><IDownload /></el-icon><span>Export</span></el-button></template>
    <div v-if="!data.leads.length" class="card"><EmptyState icon="UploadFilled" title="No leads yet" text="Upload your Excel workbook and its tabs become segments here."><el-button type="primary" @click="router.push('/import')">Upload workbook</el-button></EmptyState></div>
    <LeadTable v-else-if="as === 'table'" :leads="x.visible" selectable />
    <LeadBoard v-else-if="as === 'board'" :leads="x.visible" />
    <LeadCalendar v-else :leads="x.visible" :tasks="tasks" />
    <BulkBar />
  </Workspace>
</template>
