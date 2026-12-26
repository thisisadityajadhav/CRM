<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { useExplore } from '../stores/explore.js'
import { useSession } from '../stores/session.js'
const ui = useUi(), data = useData(), x = useExplore(), session = useSession(), router = useRouter()
const q = ref(''), at = ref(0), input = ref(), list = ref()
let from
const edit = (fn) => async () => { if (await session.requestEdit()) fn() }
const commands = computed(() => [
  ['Home', 'IHouse', () => router.push('/')], ['All leads', 'ICollection', () => { x.show(); router.push('/leads') }],
  ['Unassigned leads', 'IHelp', () => { x.show({ owner: { in: [''], ex: [] } }); router.push('/leads') }],
  ...data.segments.map((s) => [s.label || s.name, 'IFolder', () => { x.show({ segment: { in: [s.id], ex: [] } }); router.push('/leads') }]),
  ['My tasks', 'IFinished', () => router.push('/tasks')], ['Follow-ups', 'IAlarmClock', () => router.push('/follow-ups')], ['Team', 'ICoordinate', () => router.push('/team')],
  ['Reports', 'IDocument', () => router.push('/reports')], ['Data quality', 'ICircleCheck', () => router.push('/quality')], ['Change log', 'ITickets', () => router.push('/changes')], ['Settings', 'ISetting', () => router.push('/settings')],
  ['Add lead', 'IPlus', edit(() => { ui.addLead = {} })], ['Add task', 'IPlus', edit(() => { ui.task = {} })], ['Assign leads', 'IUser', edit(() => { ui.assign = { scope: 'view' } })],
  ['Import Excel', 'IUpload', () => router.push('/import')], ['Export', 'IDownload', edit(() => { ui.exporter = { scope: 'view' } })], ['Update my sheet', 'IDownload', edit(() => { ui.exporter = { kind: data.sourceFile ? 'update' : 'export' } })],
  session.mode === 'edit' ? ['Switch to Read only', 'IView', () => session.exitEdit()] : ['Switch to Edit mode', 'IEditPen', () => session.requestEdit()],
  [ui.dark ? 'Use light theme' : 'Use dark theme', ui.dark ? 'ISunny' : 'IMoon', () => ui.setPref('theme', ui.dark ? 'light' : 'dark')]
].map(([label, icon, run]) => ({ label, icon, run, kind: 'Go to' })))
const results = computed(() => {
  const s = q.value.trim().toLowerCase(), words = s.split(/\s+/)
  const has = (t) => words.every((w) => t.toLowerCase().includes(w))
  const c = commands.value.filter((r) => !s || has(r.label)).slice(0, s ? 6 : 9)
  if (!s) return c
  const hits = data.leads.filter((l) => words.every((w) => l.search.includes(w)))
  const rank = (l) => (l.companyKey.startsWith(s) ? 0 : l.companyKey.includes(s) ? 1 : 2)
  return [
    ...c, ...data.views.filter((v) => has(v.name)).map((v) => ({ label: v.name, icon: 'IStar', kind: 'View', run: () => { x.applyView(v); router.push('/leads') } })),
    ...data.people.filter((p) => has(p.name)).slice(0, 4).map((p) => ({ label: p.name, icon: 'IUser', kind: 'Person', run: () => router.push(`/team/${p.id}`) })),
    ...hits.sort((a, b) => rank(a) - rank(b)).slice(0, 12).map((l) => ({ label: l.company || 'Unnamed company', sub: [l.contact1, l.sector].filter(Boolean).join(' · '), icon: 'IOfficeBuilding', kind: 'Lead', run: () => ui.openLead(l.id) }))
  ]
})
watch(() => ui.palette, async (v) => { if (v) { from = document.activeElement; q.value = ''; at.value = 0; await nextTick(); input.value?.focus() } })
watch(q, () => { at.value = 0 })
function close() { ui.palette = false; from?.focus?.() }
function run(r) { if (!r) return; ui.palette = false; r.run() }
function move(d) { const n = results.value.length; if (!n) return; at.value = (at.value + d + n) % n; nextTick(() => list.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' })) }
</script>
<template>
  <Teleport to="body"><Transition name="fade">
    <div v-if="ui.palette" class="veil" @pointerdown.self="close">
      <div class="box" role="dialog" aria-modal="true" aria-label="Search and commands" @keydown.esc="close" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="run(results[at])" @keydown.tab.prevent>
        <div class="row in"><el-icon :size="18" class="faint"><ISearch /></el-icon><input ref="input" v-model="q" placeholder="Search leads, people, pages and actions" role="combobox" aria-expanded="true" aria-controls="pal" :aria-activedescendant="`pal-${at}`"><kbd>Esc</kbd></div>
        <div id="pal" ref="list" class="scroll res" role="listbox">
          <div v-for="(r, i) in results" :id="`pal-${i}`" :key="i" role="option" :aria-selected="i === at" class="row r" :class="{ on: i === at }" @mousemove="at = i" @click="run(r)"><el-icon class="faint"><component :is="r.icon" /></el-icon><span class="clip strong">{{ r.label }}</span><span class="clip faint small grow">{{ r.sub }}</span><span class="faint small">{{ r.kind }}</span></div>
          <p v-if="!results.length" class="faint" style="padding: 20px; text-align: center">Nothing matches “{{ q }}”.</p>
        </div>
      </div>
    </div>
  </Transition></Teleport>
</template>
<style scoped>
.veil { position: fixed; inset: 0; z-index: 3500; background: rgb(15 18 32 / 0.38); backdrop-filter: blur(2px); padding: 12vh 16px 0; }
.box { max-width: 600px; margin: 0 auto; background: var(--pop); backdrop-filter: blur(28px) saturate(1.6); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow-2); overflow: hidden; }
.in { padding: 0 16px; border-bottom: 1px solid var(--line); gap: 12px; } input { flex: 1; height: 54px; border: 0; outline: 0 !important; background: none; font: 500 16px var(--body); color: var(--ink); min-width: 0; } input::placeholder { color: var(--ink-3); }
.res { max-height: 46vh; padding: 8px; } .r { padding: 9px 12px; border-radius: 9px; gap: 12px; cursor: pointer; } .r.on { background: var(--accent-soft); } .r .strong { font-weight: 550; flex: 0 1 auto; }
</style>
