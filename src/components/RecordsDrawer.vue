<script setup>
import { computed } from 'vue'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { useSession } from '../stores/session.js'
import { useExplore } from '../stores/explore.js'
import { uniqueCompanies } from '../lib/dims.js'
import LeadTable from './LeadTable.vue'
const ui = useUi(), data = useData(), session = useSession(), x = useExplore()
const open = computed({ get: () => !!ui.records, set: (v) => { if (!v) ui.records = null } })
const leads = computed(() => (ui.records?.ids ?? []).map((i) => data.leadById.get(i)).filter(Boolean))
function select() { x.selected = new Set(ui.records.ids); ui.exporter = { scope: 'ids', ids: ui.records.ids, label: ui.records.title } }
</script>
<template>
  <el-drawer v-model="open" size="min(860px, 100vw)" :with-header="false">
    <div v-if="ui.records" class="stack">
      <header class="row"><div class="grow"><h2>{{ ui.records.title }}</h2><p class="muted num">{{ leads.length.toLocaleString() }} lead{{ leads.length === 1 ? '' : 's' }}, {{ uniqueCompanies(leads).toLocaleString() }} unique companies</p></div>
        <el-button v-if="session.mode === 'edit' && leads.length" @click="ui.assign = { scope: 'ids', ids: ui.records.ids, label: ui.records.title }"><el-icon><IUser /></el-icon><span>Assign</span></el-button>
        <el-button v-if="session.mode === 'edit' && leads.length" @click="select"><el-icon><IDownload /></el-icon><span>Export</span></el-button>
        <button class="icon-btn" aria-label="Close" @click="open = false"><el-icon><IClose /></el-icon></button></header>
      <LeadTable local :leads="leads" :columns="['company', 'contact1', 'status', 'owner', 'nextFollowUp', 'nextAction', 'segment', 'sector']" :page-size="25" />
    </div>
  </el-drawer>
</template>
