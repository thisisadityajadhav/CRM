<script setup>
/** One table cell. Plain text in Read only; in Edit mode a click swaps in the right editor. */
import { computed, nextTick, ref } from 'vue'
import { useSession } from '../stores/session.js'
import { useData } from '../stores/data.js'
import { CONNECTION_VALUES, NEXT_ACTION_VALUES, STATUSES } from '../lib/constants.js'
import { fmtDate, fmtRelative } from '../lib/dates.js'
import { isLinkedIn, safeUrl } from '../lib/derive.js'
import Pill from './Pill.vue'
import PersonAvatar from './PersonAvatar.vue'
import OwnerPicker from './OwnerPicker.vue'
const props = defineProps({ lead: { type: Object, required: true }, col: { type: Object, required: true } })
const session = useSession(), data = useData()
const on = ref(false), draft = ref(''), el = ref()
const editable = computed(() => session.mode === 'edit' && props.col.edit)
const value = computed(() => props.col.value(props.lead, data.ctx))
const url = computed(() => (props.col.link ? safeUrl(value.value) : ''))
async function start() {
  if (!editable.value) return
  draft.value = String(props.lead[props.col.edit] ?? '')
  if (props.col.editor === 'date') draft.value = value.value || null
  on.value = true
  await nextTick()
  el.value?.focus?.()
}
function save(v = draft.value) {
  if (!on.value) return
  on.value = false
  if (session.mode !== 'edit') return
  if (props.col.editor === 'number') v = v === '' || v == null ? null : Number(v)
  if (typeof v === 'string' && props.col.editor !== 'owner') v = v.trim()
  if (props.col.editor === 'owner') { if (v !== (props.lead.ownerId || '')) data.assign(new Map([[props.lead.id, v]])); return }
  if ((v ?? '') === (props.col.editor === 'date' ? value.value : props.lead[props.col.edit] ?? '')) return
  data.updateLead(props.lead.id, { [props.col.edit]: v ?? '' }, { toast: ['status', 'connection', 'nextAction'].includes(props.col.editor) })
}
const choices = computed(() => ({ status: STATUSES.map((s) => ({ v: s.value, l: s.short })), connection: [{ v: '', l: 'Automatic (from notes)' }, ...CONNECTION_VALUES.map((v) => ({ v, l: v }))], nextAction: [{ v: '', l: 'Automatic' }, ...NEXT_ACTION_VALUES.map((v) => ({ v, l: v }))] })[props.col.editor])
const AUTO = '__auto'
</script>
<template>
  <div v-if="on" class="ed" @click.stop @keydown.esc.stop="on = false">
    <OwnerPicker v-if="col.editor === 'owner'" ref="el" size="small" auto :model-value="lead.ownerId || ''" @update:model-value="save" @close="on = false" />
    <el-select v-else-if="choices" ref="el" size="small" automatic-dropdown :model-value="draft || AUTO" @change="(v) => save(v === AUTO ? '' : v)" @visible-change="(v) => !v && (on = false)"><el-option v-for="c in choices" :key="c.v" :value="c.v || AUTO" :label="c.l" /></el-select>
    <el-date-picker v-else-if="col.editor === 'date'" ref="el" v-model="draft" size="small" type="date" value-format="YYYY-MM-DD" format="D MMM YYYY" style="width: 100%" @change="(v) => save(v ?? '')" @visible-change="(v) => !v && nextTick(() => (on = false))" />
    <el-input v-else ref="el" v-model="draft" size="small" :type="col.editor === 'textarea' ? 'textarea' : 'text'" :autosize="{ minRows: 2, maxRows: 8 }" :inputmode="col.editor === 'number' ? 'numeric' : undefined" :aria-label="col.label" @blur="save()" @keydown.enter="(e) => { if (col.editor !== 'textarea' || e.metaKey || e.ctrlKey) { e.preventDefault(); save() } }" />
  </div>
  <component :is="editable ? 'button' : 'div'" v-else class="cell-v" :class="{ editable, r: col.align === 'right' }" :aria-label="editable ? `Edit ${col.label}: ${col.display?.(lead) ?? value ?? 'empty'}` : undefined" @click="editable && ($event.stopPropagation(), start())">
    <Pill v-if="['status', 'connection', 'nextAction'].includes(col.key)" :kind="col.key" :value="value" />
    <PersonAvatar v-else-if="col.key === 'owner'" :id="lead.ownerId" name :size="22" />
    <a v-else-if="url" :href="url" target="_blank" rel="noopener noreferrer" class="row li" @click.stop><el-icon><ILink /></el-icon>{{ isLinkedIn(url) ? 'LinkedIn' : 'Source' }}</a>
    <span v-else-if="col.key === 'nextFollowUp' && value" class="num" :class="{ late: lead.daysOverdue }" :title="fmtDate(value)">{{ fmtRelative(value, data.now) }}</span>
    <span v-else-if="col.date && value" class="num">{{ fmtDate(value) }}</span>
    <span v-else-if="value !== '' && value != null" class="clip" :class="{ num: typeof value === 'number' }" :title="String(value).length > 24 ? String(value).slice(0, 600) : undefined">{{ value }}</span>
    <span v-else class="faint">–</span>
  </component>
</template>
<style scoped>
.cell-v { display: flex; align-items: center; min-height: 32px; width: 100%; min-width: 0; border-radius: 7px; }
.cell-v.r { justify-content: flex-end; }
.editable { padding: 0 6px; margin: 0 -6px; width: calc(100% + 12px); cursor: text; } .editable:hover { box-shadow: inset 0 0 0 1px var(--line-strong); background: var(--surface); }
.late { color: var(--rose-ink); font-weight: 600; }
.li { gap: 5px; font-weight: 500; }
</style>
