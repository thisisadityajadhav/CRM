<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { useSession } from '../stores/session.js'
import BrandMark from './BrandMark.vue'

const props = defineProps({ drawer: Boolean })
const emit = defineEmits(['go'])
const data = useData(), ui = useUi(), x = useExplore(), session = useSession(), route = useRoute(), router = useRouter()
const slim = computed(() => !props.drawer && !ui.prefs.sidebar)

const total = computed(() => {
  const seg = new Map(), out = { unassigned: 0, mine: 0, due: 0, seg }
  for (const l of data.leads) {
    seg.set(l.segmentId, (seg.get(l.segmentId) ?? 0) + 1)
    if (!l.ownerId) out.unassigned++
    if (ui.prefs.meId && l.ownerId === ui.prefs.meId) out.mine++
    if (l.signals.includes('Overdue') || l.signals.includes('Due today')) out.due++
  }
  return out
})
const myTasks = computed(() => data.tasks.filter((t) => !t.done && (!ui.prefs.meId || t.ownerId === ui.prefs.meId)).length)
const only = (dim, v) => { const f = x.filter.facets[dim]?.in; return f?.length === 1 && f[0] === v }
const onLeads = computed(() => route.name === 'leads')
const scoped = computed(() => data.segments.some((s) => only('segment', s.id)) || only('owner', '') || (ui.prefs.meId && only('owner', ui.prefs.meId)) || x.activeView)

function leads(facets) { x.show(facets); router.push('/leads'); emit('go') }
/** Coming from a drill-down elsewhere, the list keeps it. A second click shows everything. */
function all() { if (route.name !== 'leads' && x.path.length) go('/leads'); else leads({}) }
function go(path) { router.push(path); emit('go') }
function mine() { if (ui.prefs.meId) leads({ owner: { in: [ui.prefs.meId], ex: [] } }); else go('/team') }
function openView(v) { x.applyView(v); router.push('/leads'); emit('go') }

const main = computed(() => [
  { label: 'Home', icon: 'IHouse', on: route.name === 'home', act: () => go('/') },
  { label: 'All Leads', icon: 'ICollection', on: onLeads.value && !scoped.value, n: data.leads.length, act: all },
  { label: 'My leads', icon: 'IUser', on: onLeads.value && !!ui.prefs.meId && only('owner', ui.prefs.meId), n: ui.prefs.meId ? total.value.mine : null, act: mine },
  { label: 'Unassigned', icon: 'IHelp', on: onLeads.value && only('owner', ''), n: total.value.unassigned, act: () => leads({ owner: { in: [''], ex: [] } }) }
])
const segments = computed(() => data.segments.map((s) => ({ label: s.label || s.name, icon: 'IFolder', on: onLeads.value && only('segment', s.id), n: total.value.seg.get(s.id) ?? 0, id: s.id, act: () => leads({ segment: { in: [s.id], ex: [] } }) })))
const work = computed(() => [
  { label: 'My Tasks', icon: 'IFinished', on: route.name === 'tasks', n: myTasks.value || null, act: () => go('/tasks') },
  { label: 'Follow-ups', icon: 'IAlarmClock', on: route.name === 'followups', n: total.value.due || null, hot: true, act: () => go('/follow-ups') },
  { label: 'Team', icon: 'ICoordinate', on: ['team', 'person'].includes(route.name), act: () => go('/team') },
  { label: 'Reports', icon: 'IDocument', on: route.name === 'reports', act: () => go('/reports') },
  { label: 'Data Quality', icon: 'ICircleCheck', on: route.name === 'quality', act: () => go('/quality') },
  { label: 'Settings', icon: 'ISetting', on: ['settings', 'changes'].includes(route.name), act: () => go('/settings') }
])
const groups = computed(() => [
  { items: main.value }, { title: 'Segments', items: segments.value },
  { title: 'Pinned views', items: data.views.filter((v) => v.pinned).map((v) => ({ label: v.name, icon: 'IStar', on: onLeads.value && x.activeView === v.id, act: () => openView(v) })) },
  { title: 'Work', items: work.value }
].filter((g) => g.items.length))
async function assignTab(id) { if (await session.requestEdit()) ui.assign = { scope: 'tabs', tabs: [id] } }
</script>

<template>
  <nav class="nav" :class="{ slim }" aria-label="Main">
    <div class="brand">
      <BrandMark :logo="data.settings.logo" />
      <span v-if="!slim" class="name clip">{{ data.settings.workspace }}</span>
    </div>
    <div class="scroll items">
      <div v-for="g in groups" :key="g.title || 'main'" class="group">
        <div v-if="g.title && !slim" class="title">{{ g.title }}</div>
        <div v-for="i in g.items" :key="i.label" class="line">
          <el-tooltip :content="i.label" placement="right" :disabled="!slim">
            <button class="item" :class="{ on: i.on }" :aria-current="i.on ? 'page' : undefined" :aria-label="slim ? i.label : undefined" @click="i.act">
              <el-icon :size="17"><component :is="i.icon" /></el-icon>
              <span v-if="!slim" class="clip grow" :title="i.label.length > 22 ? i.label : undefined">{{ i.label }}</span>
              <span v-if="!slim && i.n != null" class="n num" :class="{ hot: i.hot }">{{ i.n.toLocaleString('en-US') }}</span>
            </button>
          </el-tooltip>
          <button v-if="i.id && !slim && i.n" class="more icon-btn s" :aria-label="`Assign all leads in ${i.label}`" title="Assign this tab to someone" @click="assignTab(i.id)"><el-icon><IUser /></el-icon></button>
        </div>
      </div>
    </div>
    <button v-if="!drawer" class="item fold" :aria-label="slim ? 'Expand sidebar' : 'Collapse sidebar'" @click="ui.setPref('sidebar', slim)">
      <el-icon :size="17"><IExpand v-if="slim" /><IFold v-else /></el-icon><span v-if="!slim">Collapse</span>
    </button>
  </nav>
</template>

<style scoped>
.nav { display: flex; flex-direction: column; background: var(--glass); padding: 0 12px 12px; height: 100%; }
.brand { height: 60px; display: flex; align-items: center; gap: 10px; padding: 0 6px; flex: none; }
.name { font: 700 16px/1 var(--head); letter-spacing: -0.02em; line-height: 1.4; }
.items { flex: 1; margin: 0 -12px; padding: 4px 12px; overflow-x: hidden; }
.group + .group { margin-top: 18px; }
.title { font-size: 12px; font-weight: 600; color: var(--ink-3); padding: 0 10px 6px; }
.line { position: relative; }
.item { width: 100%; display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 11px; border-radius: 11px; color: var(--ink-2); font-weight: 500; font-size: 13.5px; transition: background var(--ease), color var(--ease); }
.item:hover { background: var(--hover); color: var(--ink); }
.item.on { background: var(--field-on); color: var(--accent-ink); font-weight: 600; box-shadow: var(--shadow-1); }
.n { font-size: 12px; color: var(--ink-3); font-weight: 500; transition: opacity var(--ease); }
.on .n { color: inherit; }
.n.hot { background: var(--rose-bg); color: var(--rose-ink); border-radius: 99px; padding: 1px 7px; font-weight: 600; }
.more { position: absolute; right: 4px; top: 3px; opacity: 0; background: var(--surface); border: 1px solid var(--line); }
.line:hover .more, .more:focus-visible { opacity: 1; }
.line:has(.more):hover .n { opacity: 0; }
.slim .item { justify-content: center; padding: 0; }
.slim .brand { justify-content: center; padding: 0; }
.fold { flex: none; margin-top: 8px; color: var(--ink-3); }
@media (hover: none) { .more { opacity: 1; position: static; } .line { display: flex; } }
</style>
