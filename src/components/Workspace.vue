<script setup>
/** Page frame with the shared filter bar, removable chips and collapsible filter panel. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useExplore } from '../stores/explore.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { fmtNum } from '../lib/metrics.js'
import FilterPanel from './FilterPanel.vue'
import FilterBar from './FilterBar.vue'
import ViewsMenu from './ViewsMenu.vue'
import DrillBar from './DrillBar.vue'
defineProps({ title: { type: String, required: true }, sub: { type: String, default: '' }, drill: { type: Boolean, default: true }, buckets: Boolean, assignable: { type: Boolean, default: true } })
const x = useExplore(), data = useData(), ui = useUi(), session = useSession()
const wide = ref(true)
const mq = matchMedia('(min-width: 1180px)')
const onMq = () => { wide.value = mq.matches; if (!mq.matches && ui.prefs.filters) ui.setPref('filters', false) }
onMounted(() => { onMq(); mq.addEventListener('change', onMq) }); onBeforeUnmount(() => mq.removeEventListener('change', onMq))
const open = computed({ get: () => ui.prefs.filters, set: (v) => ui.setPref('filters', v) })
const filter = computed({ get: () => x.filter, set: (v) => { x.filter = v } })

async function assign() { if (await session.requestEdit()) ui.assign = { scope: 'view' } }
</script>
<template>
  <div class="ws" :class="{ open: open && wide }">
    <div class="page">
      <header class="page-head"><div class="grow"><h1>{{ title }}</h1><p v-if="sub" class="num">{{ sub }}</p></div><slot name="actions" /></header>
      <div class="stack" style="gap: 10px">
        <FilterBar v-model="filter" v-model:path="x.path" v-model:open="open" :counts="x.counts" :crumbs="!drill">
          <template #views><ViewsMenu /></template>
          <template #tools><el-button v-if="assignable && data.leads.length" :disabled="!x.visible.length" @click="assign"><el-icon><IUser /></el-icon><span>Assign {{ x.active ? `these ${fmtNum(x.visible.length)}` : 'all' }}</span></el-button><slot name="tools" /></template>
        </FilterBar>
        <DrillBar v-if="drill" :buckets="buckets" />
      </div>
      <slot />
    </div>
    <aside v-if="open && wide" class="panel scroll" aria-label="Filters"><div class="row between ph"><h3>Filters</h3><div class="row"><button v-if="x.active" class="link small" @click="x.clear()">Clear</button><button class="icon-btn s" aria-label="Close filters" @click="open = false"><el-icon><IClose /></el-icon></button></div></div><FilterPanel v-model="x.filter" v-model:path="x.path" :counts="x.counts" /></aside>
    <el-drawer v-if="!wide" v-model="open" title="Filters" size="340px"><FilterPanel v-model="x.filter" v-model:path="x.path" :counts="x.counts" /></el-drawer>
  </div>
</template>
<style scoped>
.ws.open { display: grid; grid-template-columns: minmax(0, 1fr) 312px; }
.panel { position: sticky; top: calc(var(--top-h, 60px) + 12px); height: calc(100vh - var(--top-h, 60px) - 24px); margin: 12px 12px 12px 0; border: 1px solid var(--glass-line); border-radius: 20px; background: var(--glass); box-shadow: var(--shadow-1); padding: 0 16px 24px; }
.ph { position: sticky; top: 0; background: var(--pop); backdrop-filter: blur(20px); margin: 0 -16px; padding: 14px 16px 10px; z-index: 2; }
</style>
