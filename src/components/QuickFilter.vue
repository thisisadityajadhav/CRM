<script setup>
/** One filter as a dropdown in the bar: shows what is picked, opens the full list with live counts. */
import { computed } from 'vue'
import { DIMS, dimText } from '../lib/dims.js'
import { describeRule, pathWithout, pickedFacet } from '../lib/filter.js'
import { useData } from '../stores/data.js'
import FacetList from './FacetList.vue'
import DateFilter from './DateFilter.vue'
const props = defineProps({ dim: { type: String, required: true }, label: { type: String, required: true }, filter: { type: Object, required: true }, counts: { type: Object, required: true }, path: { type: Array, default: () => [] } })
const emit = defineEmits(['change', 'path'])
const data = useData()
const facet = computed(() => pickedFacet(props.filter, props.path, props.dim))
function setFacet(v) { const p = pathWithout(props.path, props.dim); if (p.length !== props.path.length) emit('path', p); emit('change', { ...props.filter, facets: { ...props.filter.facets, [props.dim]: v } }) }
const picked = computed(() => {
  if (props.dim === 'date') return props.filter.date.op ? describeRule(props.filter.date, data.ctx).replace(/^Last activity /, '') : ''
  const { in: a = [], ex: b = [] } = facet.value ?? {}, all = [...a, ...b]
  if (!all.length) return ''
  return `${a.length ? '' : 'not '}${dimText(props.dim, all[0], data.ctx)}${all.length > 1 ? ` +${all.length - 1}` : ''}`
})
const clear = () => (props.dim === 'date' ? emit('change', { ...props.filter, date: { ...props.filter.date, op: '', a: '', b: '' } }) : setFacet({ in: [], ex: [] }))
</script>
<template>
  <el-popover trigger="click" :width="288" placement="bottom-start" :persistent="false">
    <template #reference><button class="pill" :class="{ on: picked }" :aria-label="picked ? `${label}: ${picked}` : `Filter by ${label.toLowerCase()}`"><span>{{ label }}</span><b v-if="picked" class="clip">{{ picked }}</b><el-icon><IArrowDown /></el-icon></button></template>
    <div class="body scroll">
      <DateFilter v-if="dim === 'date'" :model-value="filter.date" @update:model-value="(date) => emit('change', { ...filter, date })" />
      <FacetList v-else bare open :dim="dim" :value="facet" :counts="counts[dim]" @change="setFacet" />
    </div>
    <button v-if="picked" class="link small" style="padding: 8px 6px 0" @click="clear">Clear {{ DIMS[dim]?.label.toLowerCase() ?? 'date' }}</button>
  </el-popover>
</template>
<style scoped>
.pill { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 11px 0 13px; border-radius: 11px; font-weight: 550; font-size: 13.5px; background: var(--field); border: 1px solid var(--line); color: var(--ink); white-space: nowrap; max-width: 260px; transition: background var(--ease), border-color var(--ease); }
.pill:hover { background: var(--field-on); border-color: var(--line-strong); }
.pill .el-icon { font-size: 11px; color: var(--ink-3); } .pill b { font-weight: 600; max-width: 150px; }
.pill.on { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent-ink); } .pill.on .el-icon { color: inherit; }
.body { max-height: min(420px, 60vh); }
</style>
