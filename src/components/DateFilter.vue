<script setup>
import { DATE_FIELDS, opArity, OPS, RULE_FIELDS } from '../lib/filter.js'
const props = defineProps({ modelValue: { type: Object, required: true } })
const emit = defineEmits(['update:modelValue'])
const set = (c) => emit('update:modelValue', { ...props.modelValue, ...c })
</script>
<template>
  <div class="d">
    <el-select :model-value="modelValue.field" size="small" aria-label="Date field" :teleported="false" @update:model-value="(field) => set({ field })"><el-option v-for="f in DATE_FIELDS" :key="f" :value="f" :label="RULE_FIELDS[f].label" /></el-select>
    <el-select :model-value="modelValue.op" size="small" clearable placeholder="Any time" aria-label="Date range" :teleported="false" @update:model-value="(op) => set({ op: op ?? '', a: '', b: '' })"><el-option v-for="[k, l] in OPS.date" :key="k" :value="k" :label="l" /></el-select>
    <div v-if="modelValue.op && opArity('date', modelValue.op)" class="row">
      <el-date-picker v-for="k in opArity('date', modelValue.op) === 2 ? ['a', 'b'] : ['a']" :key="k" :model-value="modelValue[k] || null" type="date" size="small" :teleported="false" value-format="YYYY-MM-DD" format="D MMM YYYY" :placeholder="k === 'a' ? 'From' : 'To'" style="width: 100%" @update:model-value="(v) => set({ [k]: v ?? '' })" />
    </div>
  </div>
</template>
<style scoped>.d { display: grid; gap: 8px; }</style>
