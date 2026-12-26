<script setup>
/** Nested AND/OR filter builder. Mutates nothing: every change emits a new group. */
import { computed } from 'vue'
import { newGroup, newRule, opArity, OPS, RULE_FIELDS } from '../lib/filter.js'
import { countBy, dimText } from '../lib/dims.js'
import { useData } from '../stores/data.js'
defineOptions({ name: 'RuleGroup' })
const props = defineProps({ modelValue: { type: Object, required: true }, depth: { type: Number, default: 0 } })
const emit = defineEmits(['update:modelValue', 'remove'])
const data = useData()
const set = (change) => emit('update:modelValue', { ...props.modelValue, ...change })
const setRule = (i, r) => set({ rules: props.modelValue.rules.map((x, j) => (j === i ? r : x)) })
const drop = (i) => set({ rules: props.modelValue.rules.filter((_, j) => j !== i) })
const cache = computed(() => ({ leads: data.leads, map: new Map() }))
const options = (dim) => { const c = cache.value; if (!c.map.has(dim)) c.map.set(dim, countBy(c.leads, dim, data.ctx, { ordered: true })); return c.map.get(dim) }
function field(i, r, f) { setRule(i, { ...newRule(f), id: r.id }) }
function op(i, r, o) { const t = RULE_FIELDS[r.field].type; setRule(i, { ...r, op: o, a: t === 'dim' ? (Array.isArray(r.a) ? r.a : []) : r.a, b: '' }) }
const fields = Object.entries(RULE_FIELDS)
</script>
<template>
  <div class="g" :class="{ nested: depth }">
    <div class="row between">
      <el-segmented :model-value="modelValue.op" size="small" :options="[{ label: 'All match', value: 'and' }, { label: 'Any match', value: 'or' }]" aria-label="Combine rules" @update:model-value="(op) => set({ op })" />
      <button v-if="depth" class="icon-btn s" aria-label="Remove group" @click="emit('remove')"><el-icon><IDelete /></el-icon></button>
    </div>
    <template v-for="(r, i) in modelValue.rules" :key="r.id">
      <RuleGroup v-if="r.rules" :model-value="r" :depth="depth + 1" @update:model-value="(v) => setRule(i, v)" @remove="drop(i)" />
      <div v-else class="rule">
        <div class="row">
          <el-select :model-value="r.field" size="small" filterable aria-label="Field" @update:model-value="(f) => field(i, r, f)"><el-option v-for="[k, f] in fields" :key="k" :value="k" :label="f.label" /></el-select>
          <button class="icon-btn s" aria-label="Remove rule" @click="drop(i)"><el-icon><IClose /></el-icon></button>
        </div>
        <el-select :model-value="r.op" size="small" aria-label="Condition" @update:model-value="(o) => op(i, r, o)"><el-option v-for="[k, l] in OPS[RULE_FIELDS[r.field].type]" :key="k" :value="k" :label="l" /></el-select>
        <template v-if="opArity(RULE_FIELDS[r.field].type, r.op)">
          <el-select v-if="RULE_FIELDS[r.field].type === 'dim'" :model-value="r.a" multiple filterable collapse-tags collapse-tags-tooltip size="small" placeholder="Choose values" aria-label="Values" @update:model-value="(a) => setRule(i, { ...r, a })"><el-option v-for="o in options(RULE_FIELDS[r.field].dim)" :key="o.value" :value="o.value" :label="dimText(RULE_FIELDS[r.field].dim, o.value, data.ctx)" /></el-select>
          <div v-else class="row">
            <template v-for="k in opArity(RULE_FIELDS[r.field].type, r.op) === 2 ? ['a', 'b'] : ['a']" :key="k">
              <el-date-picker v-if="RULE_FIELDS[r.field].type === 'date'" :model-value="r[k] || null" type="date" size="small" value-format="YYYY-MM-DD" format="D MMM YYYY" :placeholder="k === 'a' ? 'Date' : 'To'" style="width: 100%" @update:model-value="(v) => setRule(i, { ...r, [k]: v ?? '' })" />
              <el-input v-else :model-value="r[k]" size="small" :type="RULE_FIELDS[r.field].type === 'number' ? 'number' : 'text'" :placeholder="RULE_FIELDS[r.field].type === 'number' ? (k === 'a' ? 'Number' : 'To') : 'Text'" aria-label="Value" @update:model-value="(v) => setRule(i, { ...r, [k]: v })" />
            </template>
          </div>
        </template>
      </div>
    </template>
    <div class="row"><button class="link small" @click="set({ rules: [...modelValue.rules, newRule()] })">+ Rule</button><button v-if="depth < 3" class="link small" @click="set({ rules: [...modelValue.rules, newGroup(modelValue.op === 'and' ? 'or' : 'and')] })">+ Group</button></div>
  </div>
</template>
<style scoped>
.g { display: grid; gap: 8px; }
.nested { border: 1px solid var(--line); border-left: 2px solid var(--accent-line); border-radius: 9px; padding: 10px; background: var(--surface-2); }
.rule { display: grid; gap: 5px; padding: 8px; border: 1px solid var(--line); border-radius: 9px; background: var(--field-on); }
.g :deep(.el-segmented) { min-height: 28px; padding: 2px; }
</style>
