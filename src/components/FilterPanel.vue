<script setup>
/** Edits one filter object. Used for the global filters and for a report's own filters. */
import { computed } from 'vue'
import { FACETS, facetCounts, pathWithout, pickedFacet } from '../lib/filter.js'
import { useData } from '../stores/data.js'
import FacetList from './FacetList.vue'
import DateFilter from './DateFilter.vue'
import RuleGroup from './RuleGroup.vue'
const props = defineProps({ modelValue: { type: Object, required: true }, path: { type: Array, default: () => [] }, counts: { type: Object, default: null } })
const emit = defineEmits(['update:modelValue', 'update:path'])
const data = useData()
const live = computed(() => props.counts ?? facetCounts(data.leads, props.modelValue, props.path, data.now))
const set = (c) => emit('update:modelValue', { ...props.modelValue, ...c })
function setFacet(d, v) { const p = pathWithout(props.path, d); if (p.length !== props.path.length) emit('update:path', p); set({ facets: { ...props.modelValue.facets, [d]: v } }) }
const li = computed(() => [{ label: 'Any', value: '' }, ...['yes', 'no'].map((v) => ({ label: `${v === 'yes' ? 'Yes' : 'No'} · ${(live.value.hasLinkedIn.get(v) ?? 0).toLocaleString('en-US')}`, value: v }))])
</script>
<template>
  <div>
    <FacetList v-for="d in FACETS" :key="d" :dim="d" :value="pickedFacet(modelValue, path, d)" :counts="live[d]" :open="['segment', 'sector', 'status'].includes(d)" @change="(v) => setFacet(d, v)" />
    <section class="sec"><h4>Has LinkedIn</h4><el-segmented :model-value="modelValue.hasLinkedIn" :options="li" size="small" block aria-label="Has LinkedIn" @update:model-value="(v) => set({ hasLinkedIn: v })" /></section>
    <section class="sec">
      <h4>Date</h4>
      <DateFilter :model-value="modelValue.date" @update:model-value="(date) => set({ date })" />
    </section>
    <section class="sec"><h4>Advanced rules</h4><RuleGroup :model-value="modelValue.advanced" @update:model-value="(advanced) => set({ advanced })" /></section>
  </div>
</template>
<style scoped>
.sec { padding: 12px 4px; display: grid; gap: 8px; border-bottom: 1px solid var(--line); } .sec:last-child { border: 0; }
h4 { font: 600 13px/1.4 var(--body); letter-spacing: 0; }
</style>
