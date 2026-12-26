<script setup>
/** One filter: every option with its live count, click to include, minus to exclude. */
import { computed, ref } from 'vue'
import { DIMS, countBy } from '../lib/dims.js'
import { fmtNum } from '../lib/metrics.js'
import { useData } from '../stores/data.js'
const props = defineProps({ dim: { type: String, required: true }, value: { type: Object, default: () => ({}) }, counts: { type: Map, required: true }, open: Boolean, bare: Boolean })
const emit = defineEmits(['change'])
const data = useData()
const expanded = ref(props.open), all = ref(false), q = ref('')
const inc = computed(() => props.value?.in ?? []), exc = computed(() => props.value?.ex ?? [])
const n = computed(() => inc.value.length + exc.value.length)
const options = computed(() => {
  if (!expanded.value) return []
  const rows = countBy(data.leads, props.dim, data.ctx, { ordered: true }).map((r) => ({ ...r, live: props.counts.get(r.value) ?? 0 }))
  if (!DIMS[props.dim].sort) rows.sort((a, b) => b.live - a.live || a.label.localeCompare(b.label))
  const s = q.value.trim().toLowerCase()
  return s ? rows.filter((r) => r.label.toLowerCase().includes(s)) : rows
})
const LIMIT = 8
const shown = computed(() => (all.value || q.value ? options.value.slice(0, 200) : options.value.filter((o, i) => i < LIMIT || inc.value.includes(o.value) || exc.value.includes(o.value))))
function toggle(v, side) {
  const has = (side === 'in' ? inc : exc).value.includes(v)
  const a = inc.value.filter((x) => x !== v), b = exc.value.filter((x) => x !== v)
  if (!has) (side === 'in' ? a : b).push(v)
  emit('change', { in: a, ex: b })
}
</script>
<template>
  <section class="facet" :class="{ bare }">
    <button v-if="!bare" class="head" :aria-expanded="expanded" @click="expanded = !expanded"><span class="grow">{{ DIMS[dim].label }}</span><span v-if="n" class="badge num">{{ n }}</span><el-icon class="chev" :class="{ expanded }"><IArrowDown /></el-icon></button>
    <div v-if="expanded" class="opts">
      <el-input v-if="options.length > LIMIT || q" v-model="q" size="small" clearable :placeholder="`Find in ${DIMS[dim].plural}`" :aria-label="`Find in ${DIMS[dim].plural}`" />
      <div v-for="o in shown" :key="o.value" class="opt" :class="{ in: inc.includes(o.value), ex: exc.includes(o.value), zero: !o.live }">
        <button class="pick" role="checkbox" :aria-checked="inc.includes(o.value)" @click="toggle(o.value, 'in')"><span class="box"><el-icon v-if="inc.includes(o.value)"><ICheck /></el-icon><el-icon v-else-if="exc.includes(o.value)"><IMinus /></el-icon></span><span class="clip grow" :title="o.label">{{ o.label }}</span><span class="num cnt">{{ fmtNum(o.live) }}</span></button>
        <button class="not" :aria-pressed="exc.includes(o.value)" :aria-label="`Exclude ${o.label}`" title="Exclude" @click="toggle(o.value, 'ex')"><el-icon><IRemove /></el-icon></button>
      </div>
      <button v-if="!q && options.length > LIMIT" class="link small" style="padding: 4px 6px" @click="all = !all">{{ all ? 'Show fewer' : `Show all ${options.length}` }}</button>
      <p v-if="!shown.length" class="faint small" style="padding: 4px 6px">Nothing found</p>
    </div>
  </section>
</template>
<style scoped>
.facet { border-bottom: 1px solid var(--line); }
.bare { border: 0; } .bare .opts { padding: 0; }
.head { width: 100%; display: flex; align-items: center; gap: 8px; padding: 11px 4px; font-weight: 600; font-size: 13px; }
.badge { background: var(--accent-soft); color: var(--accent-ink); border-radius: 99px; padding: 0 7px; font-size: 11.5px; }
.chev { color: var(--ink-3); transition: transform var(--ease); font-size: 12px; } .chev.expanded { transform: rotate(180deg); }
.opts { padding-bottom: 10px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; }
.opts .el-input { margin-bottom: 5px; }
.opt { display: flex; border-radius: 7px; } .opt:hover { background: var(--hover); }
.pick { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 5px 6px; font-size: 13px; }
.box { width: 15px; height: 15px; border: 1px solid var(--line-strong); border-radius: 4px; flex: none; display: grid; place-items: center; font-size: 11px; color: var(--on-accent); background: var(--field); }
.in .box { background: var(--accent); border-color: var(--accent); }
.ex .box { background: var(--rose-ink); border-color: var(--rose-ink); } .ex .pick .clip { text-decoration: line-through; color: var(--ink-3); }
.cnt { color: var(--ink-3); font-size: 12px; } .zero:not(.in, .ex) .pick { color: var(--ink-3); }
.not { width: 26px; flex: none; display: grid; place-items: center; color: var(--ink-3); opacity: 0; } .opt:hover .not, .not:focus-visible, .ex .not { opacity: 1; } .not:hover { color: var(--rose-ink); }
@media (hover: none) { .not { opacity: 1; } }
</style>
