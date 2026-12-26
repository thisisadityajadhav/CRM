<script setup>
import { computed, ref } from 'vue'
import { addDays, addMonths, endOfMonth, fmtDate, fmtMonth, startOfMonth, startOfWeek } from '../lib/dates.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import PersonAvatar from './PersonAvatar.vue'
const props = defineProps({ leads: { type: Array, required: true }, tasks: { type: Array, default: () => [] } })
const data = useData(), ui = useUi(), session = useSession()
const month = ref(startOfMonth(data.now)), day = ref('')
const editing = computed(() => session.mode === 'edit')
const events = computed(() => {
  const m = new Map(), add = (d, e) => { if (!m.has(d)) m.set(d, []); m.get(d).push(e) }
  for (const l of props.leads) if (l.nextFollowUp) add(l.nextFollowUp, { id: l.id, kind: 'lead', title: l.company || 'Unnamed company', owner: l.ownerId, late: !!l.daysOverdue })
  for (const t of props.tasks) if (t.due && !t.done) add(t.due, { id: t.id, kind: 'task', title: t.title, owner: t.ownerId, late: t.due < data.now, task: t })
  return m
})
const days = computed(() => { const out = []; let d = startOfWeek(month.value); const end = endOfMonth(month.value); while (d <= end || out.length % 7) { out.push(d); d = addDays(d, 1) } return out })
const open = (e) => (e.kind === 'lead' ? ui.openLead(e.id) : editing.value ? (ui.task = { ...e.task }) : e.task.leadId && ui.openLead(e.task.leadId))
const drag = ref(null), over = ref('')
function drop(d) {
  const e = drag.value; drag.value = null; over.value = ''
  if (!e) return
  if (e.kind === 'lead') data.updateLead(e.id, { nextFollowUpSet: d }, { action: `Follow-up for ${e.title} moved to ${fmtDate(d)}`, toast: true })
  else data.saveTask({ ...e.task, due: d })
}
const total = computed(() => days.value.filter((d) => d.slice(0, 7) === month.value.slice(0, 7)).reduce((n, d) => n + (events.value.get(d)?.length ?? 0), 0))
</script>
<template>
  <div class="card">
    <header class="row"><button class="icon-btn" aria-label="Previous month" @click="month = addMonths(month, -1)"><el-icon><IArrowLeft /></el-icon></button><button class="icon-btn" aria-label="Next month" @click="month = addMonths(month, 1)"><el-icon><IArrowRight /></el-icon></button><h2>{{ fmtMonth(month.slice(0, 7)) }}</h2><span class="faint small num">{{ total }} due</span><span class="grow" /><el-button size="small" @click="month = startOfMonth(data.now)">Today</el-button></header>
    <div class="scroll">
      <div class="g">
        <div v-for="w in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']" :key="w" class="w">{{ w }}</div>
        <div v-for="d in days" :key="d" class="d" :class="{ out: d.slice(0, 7) !== month.slice(0, 7), today: d === data.now, over: over === d }" @dragover="drag && ($event.preventDefault(), (over = d))" @drop.prevent="drop(d)">
          <span class="n num">{{ +d.slice(8) }}</span>
          <button v-for="e in (events.get(d) ?? []).slice(0, 3)" :key="e.kind + e.id" class="e" :class="[e.kind, { late: e.late }]" :draggable="editing" @dragstart="drag = e" @dragend="drag = null; over = ''" @click="open(e)"><el-icon v-if="e.kind === 'task'"><IFinished /></el-icon><span class="clip">{{ e.title }}</span></button>
          <button v-if="(events.get(d)?.length ?? 0) > 3" class="link small" @click="day = d">+{{ events.get(d).length - 3 }} more</button>
        </div>
      </div>
    </div>
    <el-dialog :model-value="!!day" :title="fmtDate(day)" width="440" append-to-body @close="day = ''"><div class="scroll list" style="max-height: 60vh"><button v-for="e in events.get(day)" :key="e.kind + e.id" class="row li" @click="day = ''; open(e)"><PersonAvatar :id="e.owner" /><span class="grow clip">{{ e.title }}</span><span class="faint small">{{ e.kind === 'task' ? 'Task' : 'Follow-up' }}</span></button></div></el-dialog>
  </div>
</template>
<style scoped>
header { padding: 14px 18px; } h2 { margin-left: 6px; }
.g { display: grid; grid-template-columns: repeat(7, minmax(104px, 1fr)); border-top: 1px solid var(--line); min-width: 740px; }
.w { padding: 8px 10px; font-size: 12px; font-weight: 600; color: var(--ink-3); border-bottom: 1px solid var(--line); }
.d { min-height: 116px; padding: 6px; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 3px; min-width: 0; } .d:nth-child(7n) { border-right: 0; }
.out { background: var(--surface-2); } .out .n { color: var(--ink-3); opacity: 0.6; } .over { background: var(--accent-soft); }
.n { font-size: 12.5px; font-weight: 550; width: 24px; height: 24px; display: grid; place-items: center; } .today .n { background: var(--accent); color: var(--on-accent); border-radius: 50%; }
.e { display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 500; border-radius: 6px; padding: 3px 7px; background: var(--accent-soft); color: var(--accent-ink); } .e.task { background: var(--teal-bg); color: var(--teal-ink); } .e.late { background: var(--rose-bg); color: var(--rose-ink); }
.li { width: 100%; padding: 10px 4px; }
</style>
