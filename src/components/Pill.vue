<script setup>
import { computed } from 'vue'
import { CONNECTIONS, NEXT_ACTIONS, PRIORITIES, STATUS_BY_VALUE } from '../lib/constants.js'
const props = defineProps({ kind: { type: String, default: 'status' }, value: { type: String, default: '' }, tone: { type: String, default: '' } })
const item = computed(() => {
  if (props.tone) return { label: props.value, tone: props.tone }
  if (props.kind === 'status') return { label: STATUS_BY_VALUE[props.value]?.short ?? props.value, tone: STATUS_BY_VALUE[props.value]?.tone }
  const list = { connection: CONNECTIONS, nextAction: NEXT_ACTIONS, priority: PRIORITIES }[props.kind]
  return { label: props.value, tone: list.find((i) => i.value === props.value)?.tone }
})
</script>
<template><span v-if="value" class="pill" :style="{ background: `var(--${item.tone || 'slate'}-bg)`, color: `var(--${item.tone || 'slate'}-ink)` }"><i />{{ item.label }}</span><span v-else class="faint">–</span></template>
<style scoped>
.pill { display: inline-flex; align-items: center; gap: 6px; border-radius: 99px; padding: 2px 10px 2px 8px; font-size: 12.5px; font-weight: 550; line-height: 20px; white-space: nowrap; }
i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: 0.75; }
</style>
