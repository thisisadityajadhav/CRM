<script setup>
/** Pick a team member, or type a new name to add them. Emits an id, '' or 'new:Name'. */
import { computed, ref } from 'vue'
import { useData } from '../stores/data.js'
import PersonAvatar from './PersonAvatar.vue'
const props = defineProps({ modelValue: { type: String, default: '' }, none: { type: Boolean, default: true }, auto: Boolean, placeholder: { type: String, default: 'Type or pick a name' } })
const emit = defineEmits(['update:modelValue', 'close'])
const data = useData()
const el = ref()
const NONE = '__none'
const value = computed(() => (props.modelValue.startsWith('new:') ? props.modelValue.slice(4) : props.modelValue === '' && props.none ? NONE : props.modelValue))
const options = computed(() => data.people.filter((p) => p.active || p.id === props.modelValue))
function change(v) {
  if (!v || v === NONE) return emit('update:modelValue', '')
  if (data.ctx.people.has(v)) return emit('update:modelValue', v)
  const name = String(v).trim()
  emit('update:modelValue', name ? `new:${name}` : '')
}
/**
 * Enter always means the name exactly as typed: an existing person with that name, or a new one.
 * (On its own the select ignores Enter for the very first name, when its list is still empty.)
 */
let arrows = false
function key(e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { arrows = true; return }
  if (e.key !== 'Enter') { arrows = false; return }
  const name = String(e.target.value ?? '').trim()
  if (!name || arrows || e.isComposing) return
  e.preventDefault(); e.stopPropagation()
  change(options.value.find((p) => p.name.toLowerCase() === name.toLowerCase())?.id ?? name)
  el.value?.blur()
}
defineExpose({ focus: () => el.value?.focus() })
</script>
<template>
  <div class="op" @keydown.capture="key"><el-select ref="el" :model-value="value || undefined" filterable allow-create default-first-option :reserve-keyword="false" :automatic-dropdown="auto" :placeholder="placeholder" aria-label="Owner" @change="change" @visible-change="(v) => !v && emit('close')">
    <template v-if="modelValue && !modelValue.startsWith('new:')" #prefix><PersonAvatar :id="modelValue" :size="20" /></template>
    <el-option v-if="none" :value="NONE" label="Unassigned"><PersonAvatar id="" name :size="20" /></el-option>
    <el-option v-for="p in options" :key="p.id" :value="p.id" :label="p.name"><PersonAvatar :id="p.id" name :size="20" /></el-option>
    <template #empty><p class="faint small" style="padding: 12px 14px">Type a name and press Enter to add someone.</p></template>
    <template v-if="!options.length" #footer><span class="faint small">Type a name and press Enter to add someone.</span></template>
  </el-select></div>
</template>
<style scoped>
.op { width: 100%; min-width: 0; }
</style>
