<script setup>
import { computed, reactive, ref } from 'vue'
import { STATUSES } from '../lib/constants.js'
import { fmtRelative } from '../lib/dates.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { sortLeads } from '../lib/columns.js'
import { useExplore } from '../stores/explore.js'
import PersonAvatar from './PersonAvatar.vue'
const props = defineProps({ leads: { type: Array, required: true } })
const data = useData(), ui = useUi(), session = useSession(), x = useExplore()
const editing = computed(() => session.mode === 'edit')
const STEP = 30
const limit = reactive({})
const columns = computed(() => {
  const by = new Map(STATUSES.map((s) => [s.value, []]))
  for (const l of sortLeads(props.leads, x.sort, data.ctx)) by.get(l.status)?.push(l)
  return STATUSES.map((s) => ({ ...s, leads: by.get(s.value) }))
})
const drag = ref(null), over = ref('')
function start(e, l) { if (!editing.value) return e.preventDefault(); drag.value = l; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.id) }
const move = (l, status) => { if (l && l.status !== status) data.updateLead(l.id, { status }, { action: `${l.company || 'Lead'} moved to ${STATUSES.find((s) => s.value === status).short}`, toast: true }) }
function drop(status) { move(drag.value, status); drag.value = null; over.value = '' }
</script>
<template>
  <div class="board scroll" :class="{ dragging: drag }">
    <section v-for="c in columns" :key="c.value" class="col" :class="{ over: over === c.value && drag?.status !== c.value }" :aria-label="`${c.short}, ${c.leads.length} leads`" @dragover="editing && ($event.preventDefault(), (over = c.value))" @dragleave.self="over = ''" @drop.prevent="drop(c.value)">
      <header><i :style="{ background: ui.dark ? c.dark : c.light }" /><span class="strong">{{ c.short }}</span><span class="faint num">{{ c.leads.length.toLocaleString() }}</span></header>
      <div class="cards scroll">
        <article v-for="l in c.leads.slice(0, limit[c.value] ?? STEP)" :key="l.id" class="lead" :class="{ grab: editing, ghost: drag?.id === l.id }" :draggable="editing" @dragstart="start($event, l)" @dragend="drag = null; over = ''" @click="ui.openLead(l.id, c.leads.map((k) => k.id))">
          <div class="row between"><button class="strong clip grow t">{{ l.company || 'Unnamed company' }}</button>
            <el-dropdown v-if="editing" trigger="click" @command="(s) => move(l, s)"><button class="icon-btn s" :aria-label="`Move ${l.company}`" @click.stop><el-icon><IMoreFilled /></el-icon></button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="s in STATUSES" :key="s.value" :command="s.value" :disabled="s.value === l.status">Move to {{ s.short }}</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
          </div>
          <p class="muted small clip">{{ [l.contact1, l.designation].filter(Boolean).join(', ') || l.sector || 'No contact yet' }}</p>
          <div class="row between foot"><span class="small" :class="l.daysOverdue ? 'late' : 'faint'">{{ l.nextFollowUp ? fmtRelative(l.nextFollowUp, data.now) : l.connection || l.sector }}</span><PersonAvatar :id="l.ownerId" :size="22" /></div>
        </article>
        <button v-if="c.leads.length > (limit[c.value] ?? STEP)" class="link small more" @click="limit[c.value] = (limit[c.value] ?? STEP) + STEP * 2">Show more ({{ (c.leads.length - (limit[c.value] ?? STEP)).toLocaleString() }} left)</button>
        <p v-if="!c.leads.length" class="faint small none">{{ editing ? 'Drop a lead here' : 'No leads' }}</p>
      </div>
    </section>
  </div>
</template>
<style scoped>
.board { display: grid; grid-auto-flow: column; grid-auto-columns: 262px; gap: 12px; padding-bottom: 12px; margin: 0 -32px; padding-inline: 32px; }
.col { background: var(--glass); border: 1px solid var(--glass-line); border-radius: 18px; display: flex; flex-direction: column; max-height: calc(100vh - 250px); min-height: 300px; transition: border-color var(--ease), background var(--ease); }
.col.over { border-color: var(--accent); background: var(--accent-soft); }
.col header { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; font-size: 13px; } i { width: 8px; height: 8px; border-radius: 50%; }
.cards { padding: 2px 8px 10px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
.lead { background: var(--field-on); border: 1px solid var(--line); border-radius: 13px; padding: 10px 12px; cursor: pointer; transition: box-shadow var(--ease), border-color var(--ease), opacity var(--ease); }
.lead:hover { border-color: var(--line-strong); box-shadow: var(--shadow-2); } .grab { cursor: grab; } .ghost { opacity: 0.4; }
.foot { margin-top: 8px; min-height: 22px; } .late { color: var(--rose-ink); font-weight: 600; } .more, .none { text-align: center; padding: 8px; }
@media (max-width: 760px) { .board { margin: 0 -16px; padding-inline: 16px; } }
</style>
