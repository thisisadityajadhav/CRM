<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { useReport } from '../stores/report.js'
import { useData } from '../stores/data.js'
import { useSession } from '../stores/session.js'
import { useToasts } from '../stores/toasts.js'
import { SECTIONS, SECTION_LABEL, TEMPLATES } from '../report/templates.js'
import { DIMS } from '../lib/dims.js'
import { emptyFilter } from '../lib/filter.js'
import { fmtNum } from '../lib/metrics.js'
import FilterBar from '../components/FilterBar.vue'
import FilterPanel from '../components/FilterPanel.vue'
import EmptyState from '../components/EmptyState.vue'
import ViewsMenu from '../components/ViewsMenu.vue'
import PdfPreview from '../components/PdfPreview.vue'
const r = useReport(), data = useData(), session = useSession(), toasts = useToasts(), router = useRouter()
const pages = ref(0), saving = ref(false), tab = ref('report')
const naming = ref(null)
const set = (c) => { r.t = { ...r.t, ...c } }
const mine = computed(() => data.templates)
const list = computed(() => [...r.t.sections, ...SECTIONS.map((s) => s.key).filter((k) => !r.t.sections.includes(k))])
const toggle = (k) => set({ sections: r.t.sections.includes(k) ? r.t.sections.filter((s) => s !== k) : k === 'cover' ? [k, ...r.t.sections] : [...r.t.sections, k] })
const fixed = (k) => k === 'cover' || k === 'toc' // these always come first
const drag = ref('')
function shift(k, d) { const a = [...r.t.sections], i = a.indexOf(k), j = i + d; if (j < 0 || j >= a.length || fixed(a[j])) return; [a[i], a[j]] = [a[j], a[i]]; set({ sections: a }) }
function place(k, before) { if (!k || k === before || fixed(before) || !r.t.sections.includes(before)) return; const a = r.t.sections.filter((s) => s !== k); a.splice(r.t.sections.indexOf(before), 0, k); set({ sections: a }) }
const BREAK = ['segment', 'owner', 'sector', 'status', 'connection', 'nextAction', 'roleGroup', 'country', 'month']

let timer
const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (data.leads.length) r.render() }, 350) }
watch([() => r.t, () => r.leads, () => data.settings, () => data.people, () => data.tasks, () => data.segments], later)
onMounted(() => { if (data.leads.length) r.render() }); onBeforeUnmount(() => clearTimeout(timer))

async function download() {
  if (!(await session.requestEdit())) return
  saving.value = true
  try { await r.download(); toasts.success('Report downloaded', `${r.t.title}, ${pages.value} ${pages.value === 1 ? 'page' : 'pages'}`) } catch (e) { if (e.name !== 'AbortError') throw e } finally { saving.value = false }
}
async function save(asNew) {
  if (!(await session.requestEdit())) return
  if (r.saved && !asNew) r.save(); else naming.value = { name: r.saved ? `${r.t.name} copy` : r.t.title }
}
function named() { const n = naming.value.name.trim(); if (!n) return; r.save(n); naming.value = null }
async function drop(s) {
  if (!(await session.requestEdit())) return
  data.remove('templates', s.id, `Deleted report “${s.name}”`)
  if (r.t.id === s.id) r.open(TEMPLATES[0])
}
async function pick(tpl) {
  if (tpl.id === r.t.id) return
  if (r.changed && r.saved) { try { await ElMessageBox.confirm('Changes to this report have not been saved.', 'Switch template?', { confirmButtonText: 'Switch', cancelButtonText: 'Stay' }) } catch { return } }
  r.open(tpl)
}
</script>
<template>
  <div v-if="!data.leads.length" class="page"><h1>Reports</h1><section class="card"><EmptyState icon="Document" title="Nothing to report yet" text="Import your Excel file and reports are built from it."><el-button type="primary" @click="router.push('/import')">Import a file</el-button></EmptyState></section></div>
  <div v-else class="page rp">
    <header class="page-head"><div class="grow"><h1>Reports</h1><p class="num">{{ fmtNum(r.leads.length) }} of {{ fmtNum(data.leads.length) }} leads in this report<template v-if="r.t.useCurrent">. Filters are shared with Home and Leads</template><template v-else>. This report keeps its own filters. <button class="link" @click="r.setUseCurrent(true)">Use the shared filters</button></template></p></div></header>
    <FilterBar :model-value="r.filter" :path="r.path" :counts="r.counts" :open="tab === 'filters'" crumbs @update:model-value="r.setFilter" @update:path="r.setPath" @update:open="(v) => (tab = v ? 'filters' : 'report')"><template v-if="r.t.useCurrent" #views><ViewsMenu /></template></FilterBar>
    <div class="desk">
    <aside class="side card scroll" aria-label="Report settings">
      <div class="tabs"><el-segmented v-model="tab" block aria-label="Settings" :options="[{ label: 'Report', value: 'report' }, { label: 'Filters', value: 'filters' }]" /></div>
      <FilterPanel v-if="tab === 'filters'" :model-value="r.filter" :path="r.path" :counts="r.counts" @update:model-value="r.setFilter" @update:path="r.setPath" />
      <template v-else>
      <section>
        <h2>Template</h2>
        <button v-for="b in TEMPLATES" :key="b.id" class="tpl" :class="{ on: r.t.id === b.id }" :aria-pressed="r.t.id === b.id" @click="pick(b)"><el-icon><component :is="'I' + b.icon" /></el-icon><span class="grow"><b>{{ b.name }}</b><small>{{ b.about }}</small></span></button>
        <template v-if="mine.length"><h3 class="faint small" style="margin-top: 8px">Saved</h3>
          <div v-for="s in mine" :key="s.id" class="row" style="gap: 2px"><button class="tpl grow" :class="{ on: r.t.id === s.id }" :aria-pressed="r.t.id === s.id" @click="pick(s)"><el-icon><IStar /></el-icon><b class="clip">{{ s.name }}</b></button><button class="icon-btn s" :aria-label="`Delete ${s.name}`" @click="drop(s)"><el-icon><IDelete /></el-icon></button></div></template>
      </section>
      <section>
        <h2>Page</h2>
        <label><span>Title</span><el-input :model-value="r.t.title" maxlength="80" @update:model-value="(title) => set({ title })" /></label>
        <label><span>Subtitle</span><el-input :model-value="r.t.subtitle" maxlength="110" :placeholder="data.settings.workspace" @update:model-value="(subtitle) => set({ subtitle })" /></label>
        <el-segmented :model-value="r.t.orientation" block aria-label="Page direction" :options="[{ label: 'Portrait', value: 'portrait' }, { label: 'Landscape', value: 'landscape' }]" @update:model-value="(orientation) => set({ orientation })" />
      </section>
      <section>
        <h2>Sections</h2>
        <div>
          <div v-for="k in list" :key="k" class="sec" :draggable="r.t.sections.includes(k) && !fixed(k)" @dragstart="drag = k" @dragover.prevent @drop.prevent="place(drag, k)">
            <el-checkbox :model-value="r.t.sections.includes(k)" @change="toggle(k)">{{ SECTION_LABEL[k] }}</el-checkbox>
            <span v-if="r.t.sections.includes(k) && !fixed(k)" class="mv"><button class="icon-btn s" :aria-label="`Move ${SECTION_LABEL[k]} up`" @click="shift(k, -1)"><el-icon><ITop /></el-icon></button><button class="icon-btn s" :aria-label="`Move ${SECTION_LABEL[k]} down`" @click="shift(k, 1)"><el-icon><IBottom /></el-icon></button></span>
          </div>
        </div>
      </section>
      <section>
        <h2>Detail</h2>
        <label v-if="r.t.sections.includes('breakdown')"><span>Drill level of the breakdown</span><el-select :model-value="r.t.breakdown" @update:model-value="(breakdown) => set({ breakdown })"><el-option v-for="d in BREAK" :key="d" :value="d" :label="DIMS[d].label" /></el-select></label>
        <label><span>Drill-down pages at the end</span><el-select :model-value="r.t.appendix" @update:model-value="(appendix) => set({ appendix })"><el-option value="" label="None" /><el-option value="segment" label="One page per segment" /><el-option value="owner" label="One page per owner" /><el-option value="sector" label="One page per sector" /></el-select></label>
        <label><span>Most rows in a list</span><el-input-number :model-value="r.t.rowLimit" :min="10" :max="5000" :step="50" style="width: 100%" @change="(v) => set({ rowLimit: v ?? 200 })" /></label>
      </section>
      </template>
    </aside>
    <div class="main card">
      <div class="bar"><span class="strong clip">{{ r.t.title || 'Report' }}</span><span class="faint small num" role="status">{{ r.busy ? 'Updating…' : pages ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : '' }}</span><span class="grow" />
        <el-button v-if="r.saved && r.changed" @click="save(false)">Save changes</el-button><el-button @click="save(true)">{{ r.saved ? 'Save a copy' : 'Save template' }}</el-button>
        <el-button type="primary" :loading="saving" :disabled="!r.leads.length || (!r.t.sections.length && !r.t.appendix)" @click="download"><el-icon v-if="!saving"><IDownload /></el-icon><span>Download PDF</span></el-button></div>
      <EmptyState v-if="!r.leads.length" icon="Search" title="No leads match these filters" text="Remove a filter to build the report."><el-button @click="r.setFilter(emptyFilter()), r.setPath([])">Clear all filters</el-button></EmptyState>
      <EmptyState v-else-if="r.error" icon="Warning" title="This report could not be built" :text="r.error"><el-button @click="r.render()">Try again</el-button></EmptyState>
      <PdfPreview v-else class="view" :class="{ busy: r.busy }" :bytes="r.bytes" :title="r.t.title" @pages="(n) => (pages = n)" />
    </div>
    </div>
    <el-dialog :model-value="!!naming" title="Save report template" width="410" append-to-body @close="naming = null"><form v-if="naming" class="stack" @submit.prevent="named"><el-input v-model="naming.name" maxlength="60" aria-label="Template name" autofocus /><p class="muted small">Keeps the sections, page setup and the filters you have now.</p><div class="actions"><el-button @click="naming = null">Cancel</el-button><el-button type="primary" native-type="submit" :disabled="!naming.name.trim()">Save</el-button></div></form></el-dialog>
  </div>
</template>
<style scoped>
.rp { height: calc(100vh - var(--top-h, 60px)); min-height: 720px; padding-bottom: 16px; gap: 16px; }
.desk { flex: 1; min-height: 0; display: grid; grid-template-columns: 324px minmax(0, 1fr); gap: 16px; }
.side { padding: 0 18px 20px; } .tabs { position: sticky; top: 0; z-index: 3; padding: 14px 18px 8px; margin: 0 -18px; background: var(--pop); backdrop-filter: blur(20px); border-radius: 18px 18px 0 0; }
section { padding: 20px 0; display: grid; gap: 10px; border-bottom: 1px solid var(--line); } section:last-child { border: 0; } h2 { font-size: 15px; }
.tpl { display: flex; align-items: flex-start; gap: 10px; padding: 9px 10px; border-radius: 9px; border: 1px solid transparent; min-width: 0; transition: background var(--ease); } .tpl .el-icon { margin-top: 3px; color: var(--ink-2); flex: none; } .tpl b { font-weight: 550; display: block; } .tpl small { font-size: 12.5px; color: var(--ink-2); line-height: 1.4; display: block; }
.tpl:hover { background: var(--hover); } .tpl.on { background: var(--accent-soft); border-color: var(--accent-line); } .tpl.on .el-icon, .tpl.on b { color: var(--accent-ink); }
label { display: grid; gap: 5px; } label > span { font-size: 13px; color: var(--ink-2); }
.sec { display: flex; align-items: center; justify-content: space-between; min-height: 32px; padding: 0 6px; margin: 0 -6px; border-radius: 7px; } .sec:hover { background: var(--hover); } .sec[draggable='true'] { cursor: grab; } .mv { display: flex; opacity: 0.4; } .sec:hover .mv, .mv:focus-within { opacity: 1; }
.main { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
.bar { display: flex; align-items: center; gap: 10px; padding: 12px 18px; border-bottom: 1px solid var(--line); }
.view { flex: 1; min-height: 0; transition: opacity var(--ease); } .view.busy { opacity: 0.6; }
@media (max-width: 980px) { .rp { height: auto; } .desk { grid-template-columns: minmax(0, 1fr); } .main { height: 78vh; order: -1; } .bar { flex-wrap: wrap; } }
</style>
