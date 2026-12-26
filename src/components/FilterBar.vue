<script setup>
/** The one filter bar. Pages pass the shared filters; a saved report passes its own. */
import { computed } from 'vue'
import { useData } from '../stores/data.js'
import { applyFilter, chips, clone, emptyFilter } from '../lib/filter.js'
import { hasValue } from '../lib/dims.js'
import { fmtNum } from '../lib/metrics.js'
import QuickFilter from './QuickFilter.vue'
const props = defineProps({ modelValue: { type: Object, required: true }, path: { type: Array, default: () => [] }, counts: { type: Object, required: true }, open: Boolean, crumbs: Boolean })
const emit = defineEmits(['update:modelValue', 'update:path', 'update:open'])
const data = useData()
const set = (f) => emit('update:modelValue', f)
const list = computed(() => chips(props.modelValue, data.ctx))
const shown = computed(() => list.value.filter((c) => c.key !== 'q'))
const QUICK = [['segment', 'Tab'], ['sector', 'Sector'], ['status', 'Status'], ['owner', 'Owner'], ['date', 'Date']]

/* One tap for the questions asked most. Each is an ordinary filter, so it also shows as a chip. */
const OWN = ['stage', 'progress', 'signal']
const PRESETS = [
  { key: 'all', label: 'All', on: {}, hint: 'Every lead' },
  { key: 'new', label: 'Not contacted', on: { progress: ['Not contacted yet'] }, hint: 'No outreach yet' },
  { key: 'contacted', label: 'Contacted', on: { stage: ['Contacted'] }, hint: 'Everyone we have reached out to, including those followed up' },
  { key: 'followed', label: 'Followed up', on: { stage: ['Followed up'] }, hint: 'At least one follow-up done, or further along' },
  { key: 'due', label: 'Follow-up due', on: { signal: ['Overdue', 'Due today'] }, hint: 'Overdue or due today' },
  { key: 'replied', label: 'Replied', on: { stage: ['Replied / In progress'] }, hint: 'Replied, in progress or converted' },
  { key: 'won', label: 'Converted', on: { stage: ['Converted'] }, hint: 'Status is Converted' }
]
const without = (f) => { const facets = { ...f.facets }; for (const d of OWN) delete facets[d]; return { ...f, facets } }
const pool = computed(() => applyFilter(data.leads, without(props.modelValue), props.path, data.now))
const match = (l, on) => Object.entries(on).every(([d, vs]) => vs.some((v) => hasValue(l, d, v)))
const presets = computed(() => PRESETS.map((p) => ({ ...p, n: pool.value.reduce((n, l) => n + (match(l, p.on) ? 1 : 0), 0) })))
const current = computed(() => {
  const cur = OWN.map((d) => [d, props.modelValue.facets[d]]).filter(([, f]) => f?.in?.length || f?.ex?.length)
  return PRESETS.find((p) => { const e = Object.entries(p.on); return e.length === cur.length && cur.every(([d, f]) => !f.ex?.length && p.on[d]?.length === f.in.length && f.in.every((v) => p.on[d].includes(v))) })?.key
})
function preset(p) { const f = clone(without(props.modelValue)); for (const [d, v] of Object.entries(p.on)) f.facets[d] = { in: [...v], ex: [] }; set(f) }
function drop(c) { const f = clone(props.modelValue); c.remove(f); set(f) }
function clear() { set(emptyFilter()); emit('update:path', []) }
</script>
<template>
  <div class="fb">
    <div class="row wrap">
      <el-input :model-value="modelValue.q" class="q" clearable placeholder="Search leads" aria-label="Search leads" @update:model-value="(q) => set({ ...modelValue, q: q ?? '' })"><template #prefix><el-icon><ISearch /></el-icon></template></el-input>
      <QuickFilter v-for="[d, l] in QUICK" :key="d" :dim="d" :label="l" :filter="modelValue" :counts="counts" :path="path" @path="(p) => emit('update:path', p)" @change="set" />
      <el-button :aria-expanded="open" :class="{ on: open }" @click="emit('update:open', !open)"><el-icon><IFilter /></el-icon><span>Filters<template v-if="list.length"> ({{ list.length }})</template></span></el-button>
      <slot name="views" />
    </div>
    <div class="row wrap second">
      <div class="presets scroll" role="group" aria-label="Quick lead lists">
        <button v-for="p in presets" :key="p.key" :class="{ on: current === p.key }" :aria-pressed="current === p.key" :title="p.hint" @click="preset(p)">{{ p.label }} <span class="num">{{ fmtNum(p.n) }}</span></button>
      </div>
      <span class="grow" />
      <slot name="tools" />
    </div>
    <div v-if="shown.length || (crumbs && path.length)" class="row wrap chips">
      <span v-for="(c, i) in crumbs ? path : []" :key="'p' + i" class="chip"><span class="clip">{{ c.label }}</span><button :aria-label="`Remove ${c.label}`" @click="emit('update:path', path.filter((_, j) => j !== i))"><el-icon><IClose /></el-icon></button></span>
      <span v-for="c in shown" :key="c.key" class="chip" :class="{ ex: c.exclude }"><span class="clip" :title="c.label">{{ c.label }}</span><button :aria-label="`Remove filter ${c.label}`" @click="drop(c)"><el-icon><IClose /></el-icon></button></span>
      <button class="link small" @click="clear">Clear all</button>
    </div>
  </div>
</template>
<style scoped>
.fb { display: grid; gap: 10px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
.q { width: min(250px, 100%); }
.el-button.on { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent-ink); }
.presets { display: flex; gap: 2px; padding: 3px; border-radius: 13px; background: var(--field); border: 1px solid var(--line); max-width: 100%; scrollbar-width: none; }
.presets button { height: 30px; padding: 0 8px; border-radius: 10px; font-size: 13px; font-weight: 550; color: var(--ink-2); white-space: nowrap; transition: background var(--ease), color var(--ease); }
.presets span { color: var(--ink-3); font-weight: 500; margin-left: 3px; } .presets button:hover { background: var(--hover); color: var(--ink); }
.presets .on { background: var(--accent); color: var(--on-accent); box-shadow: 0 4px 12px -4px var(--accent); } .presets .on:hover { background: var(--accent); color: var(--on-accent); } .presets .on span { color: inherit; }
.chip { display: inline-flex; align-items: center; gap: 4px; background: var(--accent-soft); color: var(--accent-ink); border-radius: 9px; padding: 3px 4px 3px 10px; font-size: 12.5px; font-weight: 500; max-width: min(420px, 100%); }
.chip.ex { background: var(--rose-bg); color: var(--rose-ink); }
.chip button { width: 20px; height: 20px; display: grid; place-items: center; border-radius: 6px; font-size: 12px; flex: none; } .chip button:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
</style>
