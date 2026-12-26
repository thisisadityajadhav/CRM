<script setup>
/** Edits one filter object. Used for the global filters and for a report's own filters. */
import { computed } from 'vue'
import { DATE_FIELDS, FACETS, facetCounts, opArity, OPS, RULE_FIELDS } from '../lib/filter.js'
import { useData } from '../stores/data.js'
import FacetList from './FacetList.vue'
import RuleGroup from './RuleGroup.vue'
const props = defineProps({ modelValue: { type: Object, required: true }, path: { type: Array, default: () => [] }, counts: { type: Object, default: null } })
const emit = defineEmits(['update:modelValue'])
const data = useData()
const live = computed(() => props.counts ?? facetCounts(data.leads, props.modelValue, props.path, data.now))
const set = (c) => emit('update:modelValue', { ...props.modelValue, ...c })
const setDate = (c) => set({ date: { ...props.modelValue.date, ...c } })
const li = computed(() => [{ label: 'Any', value: '' }, ...['yes', 'no'].map((v) => ({ label: `${v === 'yes' ? 'Yes' : 'No'} · ${(live.value.hasLinkedIn.get(v) ?? 0).toLocaleString('en-US')}`, value: v }))])
</script>
<template>
  <div>
    <FacetList v-for="d in FACETS" :key="d" :dim="d" :value="modelValue.facets[d]" :counts="live[d]" :open="['segment', 'owner', 'status'].includes(d)" @change="(v) => set({ facets: { ...modelValue.facets, [d]: v } })" />
    <section class="sec"><h4>Has LinkedIn</h4><el-segmented :model-value="modelValue.hasLinkedIn" :options="li" size="small" block aria-label="Has LinkedIn" @update:model-value="(v) => set({ hasLinkedIn: v })" /></section>
    <section class="sec">
      <h4>Date</h4>
      <el-select :model-value="modelValue.date.field" size="small" aria-label="Date field" @update:model-value="(field) => setDate({ field })"><el-option v-for="f in DATE_FIELDS" :key="f" :value="f" :label="RULE_FIELDS[f].label" /></el-select>
      <el-select :model-value="modelValue.date.op" size="small" clearable placeholder="Any time" aria-label="Date range" @update:model-value="(op) => setDate({ op: op ?? '', a: '', b: '' })"><el-option v-for="[k, l] in OPS.date" :key="k" :value="k" :label="l" /></el-select>
      <div v-if="modelValue.date.op && opArity('date', modelValue.date.op)" class="row">
        <el-date-picker v-for="k in opArity('date', modelValue.date.op) === 2 ? ['a', 'b'] : ['a']" :key="k" :model-value="modelValue.date[k] || null" type="date" size="small" value-format="YYYY-MM-DD" format="D MMM YYYY" :placeholder="k === 'a' ? 'From' : 'To'" style="width: 100%" @update:model-value="(v) => setDate({ [k]: v ?? '' })" />
      </div>
    </section>
    <section class="sec"><h4>Advanced rules</h4><RuleGroup :model-value="modelValue.advanced" @update:model-value="(advanced) => set({ advanced })" /></section>
  </div>
</template>
<style scoped>
.sec { padding: 12px 4px; display: grid; gap: 8px; border-bottom: 1px solid var(--line); } .sec:last-child { border: 0; }
h4 { font: 600 13px/1.4 var(--body); letter-spacing: 0; }
</style>
