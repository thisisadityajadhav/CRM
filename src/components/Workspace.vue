<script setup>
/** Page frame with the shared filter bar, removable chips and collapsible filter panel. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useExplore } from '../stores/explore.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { fmtNum } from '../lib/metrics.js'
import FilterPanel from './FilterPanel.vue'
import DrillBar from './DrillBar.vue'
defineProps({ title: { type: String, required: true }, sub: { type: String, default: '' }, drill: { type: Boolean, default: true }, assignable: { type: Boolean, default: true } })
const x = useExplore(), data = useData(), ui = useUi(), session = useSession()
const wide = ref(true)
const mq = matchMedia('(min-width: 1180px)')
const onMq = () => { wide.value = mq.matches; if (!mq.matches && ui.prefs.filters) ui.setPref('filters', false) }
onMounted(() => { onMq(); mq.addEventListener('change', onMq) }); onBeforeUnmount(() => mq.removeEventListener('change', onMq))
const open = computed({ get: () => ui.prefs.filters, set: (v) => ui.setPref('filters', v) })
const q = computed({ get: () => x.filter.q, set: (v) => { x.filter = { ...x.filter, q: v ?? '' } } })
const chips = computed(() => x.chipList.filter((c) => c.key !== 'q'))

async function assign() { if (await session.requestEdit()) ui.assign = { scope: 'view' } }
async function manage(cmd, v) {
  if (cmd === 'open') return x.applyView(v)
  if (!(await session.requestEdit())) return
  if (cmd === 'new') ui.saveView = { name: '' }
  if (cmd === 'rename') ui.saveView = { id: v.id, name: v.name }
  if (cmd === 'update') data.put('views', { id: v.id, ...x.viewState() }, `Updated view “${v.name}”`)
  if (cmd === 'copy') { const { id, createdAt, updatedAt, ...rest } = v; void id; void createdAt; void updatedAt; data.put('views', { ...rest, name: `${v.name} copy`, pinned: false }, `Duplicated “${v.name}”`) }
  if (cmd === 'pin') data.put('views', { id: v.id, pinned: !v.pinned }, v.pinned ? `Unpinned “${v.name}”` : `Pinned “${v.name}”`)
  if (cmd === 'delete') data.remove('views', v.id, `Deleted view “${v.name}”`)
}
</script>
<template>
  <div class="ws" :class="{ open: open && wide }">
    <div class="page">
      <header class="page-head"><div class="grow"><h1>{{ title }}</h1><p v-if="sub" class="num">{{ sub }}</p></div><slot name="actions" /></header>
      <div class="stack" style="gap: 10px">
        <div class="row wrap">
          <el-input v-model="q" class="q" clearable placeholder="Search company, person, notes…" aria-label="Search leads"><template #prefix><el-icon><ISearch /></el-icon></template></el-input>
          <el-button :aria-expanded="open" :class="{ on: open }" @click="open = !open"><el-icon><IFilter /></el-icon><span>Filters<template v-if="x.chipList.length"> · {{ x.chipList.length }}</template></span></el-button>
          <el-popover trigger="click" :width="300" placement="bottom-start">
            <template #reference><el-button><el-icon><IStar /></el-icon><span class="clip" style="max-width: 160px">{{ data.views.find((v) => v.id === x.activeView)?.name ?? 'Views' }}</span></el-button></template>
            <p v-if="!data.views.length" class="faint small" style="padding: 4px 6px 10px">Save the current filters, drill-down, sorting and columns to come back to them later.</p>
            <div v-for="v in data.views" :key="v.id" class="view"><button class="grow clip" :class="{ strong: v.id === x.activeView }" @click="manage('open', v)">{{ v.name }}</button>
              <button class="icon-btn s" :aria-label="v.pinned ? `Unpin ${v.name}` : `Pin ${v.name} to the sidebar`" :title="v.pinned ? 'Unpin' : 'Pin to sidebar'" @click="manage('pin', v)"><el-icon><IStarFilled v-if="v.pinned" style="color: var(--accent)" /><IStar v-else /></el-icon></button>
              <el-dropdown trigger="click" @command="(c) => manage(c, v)"><button class="icon-btn s" :aria-label="`More for ${v.name}`"><el-icon><IMoreFilled /></el-icon></button><template #dropdown><el-dropdown-menu><el-dropdown-item command="update">Save current state to this view</el-dropdown-item><el-dropdown-item command="rename">Rename</el-dropdown-item><el-dropdown-item command="copy">Duplicate</el-dropdown-item><el-dropdown-item command="delete" divided>Delete</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
            </div>
            <button class="link small" style="padding: 8px 6px 2px" @click="manage('new')">+ Save current view</button>
          </el-popover>
          <el-button v-if="assignable && data.leads.length" :disabled="!x.visible.length" @click="assign"><el-icon><IUser /></el-icon><span>Assign {{ x.active ? `these ${fmtNum(x.visible.length)}` : 'all' }}</span></el-button>
          <span class="grow" />
          <slot name="tools" />
        </div>
        <div v-if="chips.length || x.path.length" class="row wrap chips">
          <span v-for="(c, i) in drill ? [] : x.path" :key="'p' + i" class="chip"><span class="clip">{{ c.label }}</span><button :aria-label="`Remove ${c.label}`" @click="x.path = x.path.filter((_, j) => j !== i)"><el-icon><IClose /></el-icon></button></span>
          <span v-for="c in chips" :key="c.key" class="chip" :class="{ ex: c.exclude }"><span class="clip" :title="c.label">{{ c.label }}</span><button :aria-label="`Remove filter ${c.label}`" @click="x.removeChip(c)"><el-icon><IClose /></el-icon></button></span>
          <button v-if="x.active" class="link small" @click="x.clear()">Clear all</button>
        </div>
        <DrillBar v-if="drill" />
      </div>
      <slot />
    </div>
    <aside v-if="open && wide" class="panel scroll" aria-label="Filters"><div class="row between ph"><h3>Filters</h3><div class="row"><button v-if="x.active" class="link small" @click="x.clear()">Clear</button><button class="icon-btn s" aria-label="Close filters" @click="open = false"><el-icon><IClose /></el-icon></button></div></div><FilterPanel v-model="x.filter" :path="x.path" :counts="x.counts" /></aside>
    <el-drawer v-if="!wide" v-model="open" title="Filters" size="340px"><FilterPanel v-model="x.filter" :path="x.path" :counts="x.counts" /></el-drawer>
  </div>
</template>
<style scoped>
.ws.open { display: grid; grid-template-columns: minmax(0, 1fr) 300px; }
.panel { position: sticky; top: var(--top-h, 60px); height: calc(100vh - var(--top-h, 60px)); border-left: 1px solid var(--line); background: var(--surface-2); padding: 0 16px 40px; }
.ph { position: sticky; top: 0; background: var(--surface-2); padding: 14px 0 8px; z-index: 2; }
.q { width: min(240px, 100%); }
.el-button.on { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent-ink); }
.chip { display: inline-flex; align-items: center; gap: 4px; background: var(--accent-soft); color: var(--accent-ink); border-radius: 8px; padding: 3px 4px 3px 10px; font-size: 12.5px; font-weight: 500; max-width: 420px; }
.chip.ex { background: var(--rose-bg); color: var(--rose-ink); }
.chip button { width: 20px; height: 20px; display: grid; place-items: center; border-radius: 5px; font-size: 12px; } .chip button:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
.view { display: flex; align-items: center; gap: 2px; border-radius: 8px; padding-left: 6px; } .view:hover { background: var(--hover); } .view > .grow { padding: 7px 0; }
</style>
