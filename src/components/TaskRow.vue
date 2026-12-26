<script setup>
import { computed } from 'vue'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { fmtDate, fmtRelative } from '../lib/dates.js'
import Pill from './Pill.vue'
import PersonAvatar from './PersonAvatar.vue'
const props = defineProps({ task: { type: Object, required: true }, hideLead: Boolean })
const data = useData(), ui = useUi(), session = useSession()
const editing = computed(() => session.mode === 'edit')
const late = computed(() => !props.task.done && props.task.due && props.task.due < data.now)
</script>
<template>
  <div class="t row" :class="{ done: task.done }">
    <el-checkbox :model-value="task.done" :disabled="!editing" :aria-label="`Mark ${task.title} as done`" @change="data.toggleTask(task.id)" />
    <div class="grow"><component :is="editing ? 'button' : 'span'" class="strong title" @click="editing && (ui.task = { ...task })">{{ task.title }}</component><p v-if="task.detail" class="muted small clip">{{ task.detail }}</p>
      <button v-if="task.leadId && !hideLead" class="link small" @click="ui.openLead(task.leadId)">{{ data.ctx.leadName(task.leadId) }}</button></div>
    <Pill kind="priority" :value="task.priority" /><span class="num small due" :class="{ late }" :title="fmtDate(task.due)">{{ task.due ? fmtRelative(task.due, data.now) : 'No date' }}</span><PersonAvatar :id="task.ownerId" />
    <button v-if="editing" class="icon-btn s" :aria-label="`Delete ${task.title}`" @click="data.remove('tasks', task.id, `Deleted task “${task.title}”`)"><el-icon><IDelete /></el-icon></button>
  </div>
</template>
<style scoped>
.t { padding: 11px 4px; gap: 12px; } .title { display: block; } .done .title { text-decoration: line-through; color: var(--ink-3); } .due { width: 92px; text-align: right; color: var(--ink-2); } .late { color: var(--rose-ink); font-weight: 600; }
@media (max-width: 560px) { .t { flex-wrap: wrap; } .t .grow { flex-basis: 70%; } }
</style>
