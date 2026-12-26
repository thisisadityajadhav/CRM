<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { useSession } from '../stores/session.js'
import { COLUMN_BY_KEY } from '../lib/columns.js'
import { isLinkedIn, safeUrl } from '../lib/derive.js'
import { fmtDate, fmtDateTime, fmtRelative, toISO } from '../lib/dates.js'
import StagePath from './StagePath.vue'
import InlineCell from './InlineCell.vue'
import OwnerPicker from './OwnerPicker.vue'
import PersonAvatar from './PersonAvatar.vue'
import Pill from './Pill.vue'
import TaskRow from './TaskRow.vue'
const ui = useUi(), data = useData(), session = useSession()
const lead = computed(() => data.leadById.get(ui.leadId))
const open = computed({ get: () => !!lead.value, set: (v) => { if (!v) ui.leadId = '' } })
const editing = computed(() => session.mode === 'edit')
const at = computed(() => ui.leadList.indexOf(ui.leadId))
const step = (d) => { const id = ui.leadList[at.value + d]; if (id) ui.leadId = id }

const contacts = computed(() => [1, 2].map((n) => ({ name: lead.value[`contact${n}`], url: safeUrl(lead.value[`linkedin${n}`]) })).filter((c) => c.name || c.url))
const field = (key, label) => ({ ...COLUMN_BY_KEY[key], label: label ?? COLUMN_BY_KEY[key].label })
const fields = computed(() => ['company', 'sector', ...(lead.value.market || lead.value.segmentId === 'pharma' ? ['market', 'mappedRole'] : []), 'designation', 'contact1', 'linkedin1', 'contact2', 'linkedin2', 'connection', 'lastActivity', 'nextFollowUp', 'nextAction', 'sno'].map((k) => field(k)))

const notes = ref('')
watch(() => [lead.value?.id, lead.value?.notes], () => { notes.value = lead.value?.notes ?? '' }, { immediate: true })
function saveNotes() { if (editing.value && lead.value && notes.value.trim() !== (lead.value.notes ?? '').trim()) data.updateLead(lead.value.id, { notes: notes.value.trim() }, { toast: 'Notes saved' }) }

const TYPES = ['Request sent', 'Accepted', 'Message', 'Reply', 'Call', 'Meeting', 'Email', 'Note']
const act = reactive({ type: 'Message', date: data.now, note: '' })
watch(() => ui.leadId, () => { act.type = 'Message'; act.date = data.now; act.note = '' })
function log() { data.logActivity(lead.value.id, { ...act, personId: ui.prefs.meId }); act.note = '' }

const tasks = computed(() => data.tasks.filter((t) => t.leadId === ui.leadId))
const timeline = computed(() => {
  if (!lead.value) return []
  const l = lead.value, out = []
  for (const t of l.touches) out.push({ key: 'n' + t.date + t.text, day: t.date, ts: Date.parse(t.date + 'T12:00'), icon: 'IDocument', title: t.text, meta: 'From notes' })
  for (const a of data.store.activities.values()) if (a.leadId === l.id) out.push({ key: a.id, id: a.id, day: a.date, ts: Math.max(Date.parse(a.date + 'T12:00'), a.date === toISO(new Date(a.createdAt)) ? a.createdAt : 0), icon: 'IChatLineRound', title: a.type, text: a.note, who: a.personId })
  for (const c of data.log) if (c.entityId === l.id) out.push({ key: c.id, day: toISO(new Date(c.ts)), ts: c.ts, icon: 'IEditPen', title: c.field === 'Record' ? `Lead ${c.new.toLowerCase()}` : `${c.field} changed`, from: c.field === 'Record' ? '' : c.old || 'empty', to: c.field === 'Record' ? '' : c.new || 'empty' })
  out.push({ key: 'c', day: toISO(new Date(l.createdAt)), ts: l.createdAt - 1, icon: 'IUpload', title: l.origin ? `Imported from ${l.origin}` : 'Added by hand' })
  return out.sort((a, b) => b.ts - a.ts)
})
const showAll = ref(false)
watch(() => ui.leadId, () => { showAll.value = false })
async function del() {
  try { await ElMessageBox.confirm('Its tasks and logged activity go with it. You can undo this until you close the app.', `Delete ${lead.value.company || 'this lead'}?`, { confirmButtonText: 'Delete', confirmButtonClass: 'el-button--danger', cancelButtonText: 'Keep' }) } catch { return }
  const id = ui.leadId; ui.leadId = ''; data.deleteLeads([id])
}
</script>
<template>
  <el-drawer v-model="open" size="min(760px, 100vw)" :with-header="false" @close="saveNotes">
    <div v-if="lead" class="stack">
      <header class="row top">
        <div class="grow"><div class="faint small row" style="gap: 6px">{{ data.segmentName(lead.segmentId) }}<template v-if="lead.sector"> · {{ lead.sector }}</template></div><h1 class="clip" :title="lead.company">{{ lead.company || 'Unnamed company' }}</h1></div>
        <template v-if="at >= 0 && ui.leadList.length > 1"><span class="faint small num">{{ at + 1 }} of {{ ui.leadList.length.toLocaleString() }}</span><button class="icon-btn" :disabled="at <= 0" aria-label="Previous lead" @click="step(-1)"><el-icon><IArrowUp /></el-icon></button><button class="icon-btn" :disabled="at >= ui.leadList.length - 1" aria-label="Next lead" @click="step(1)"><el-icon><IArrowDown /></el-icon></button></template>
        <button v-if="editing" class="icon-btn" aria-label="Delete lead" title="Delete" @click="del"><el-icon><IDelete /></el-icon></button>
        <button class="icon-btn" aria-label="Close" @click="open = false"><el-icon><IClose /></el-icon></button>
      </header>
      <StagePath :status="lead.status" :editable="editing" @change="(s) => data.updateLead(lead.id, { status: s }, { toast: true })" />
      <div class="facts">
        <div><span class="faint small">Owner</span><OwnerPicker v-if="editing" :model-value="lead.ownerId || ''" @update:model-value="(v) => data.assign(new Map([[lead.id, v]]))" /><PersonAvatar v-else :id="lead.ownerId" name /></div>
        <div><span class="faint small">Next action</span><Pill kind="nextAction" :value="lead.nextAction" /></div>
        <div><span class="faint small">Next follow-up</span><b class="num" :class="{ late: lead.daysOverdue }" :title="fmtDate(lead.nextFollowUp)">{{ lead.nextFollowUp ? fmtRelative(lead.nextFollowUp, data.now) : '–' }}</b></div>
        <div><span class="faint small">Connection</span><Pill kind="connection" :value="lead.connection" /></div>
      </div>
      <div v-if="contacts.length" class="row wrap">
        <component :is="c.url ? 'a' : 'span'" v-for="(c, i) in contacts" :key="i" class="contact" :href="c.url || undefined" target="_blank" rel="noopener noreferrer"><span class="strong">{{ c.name || 'Contact ' + (i + 1) }}</span><span class="small row" style="gap: 4px"><template v-if="c.url"><el-icon><ILink /></el-icon>{{ isLinkedIn(c.url) ? 'Open LinkedIn' : 'Open source page' }}</template><template v-else>No profile yet</template></span></component>
      </div>
      <section v-if="editing" class="card pad log">
        <h3>Log activity</h3>
        <div class="row wrap"><el-select v-model="act.type" style="width: 150px" aria-label="Type"><el-option v-for="t in TYPES" :key="t" :value="t" /></el-select><el-date-picker v-model="act.date" type="date" value-format="YYYY-MM-DD" format="D MMM YYYY" :clearable="false" :disabled-date="(d) => toISO(d) > data.now" style="width: 150px" /><el-input v-model="act.note" class="grow" style="min-width: 160px" placeholder="What happened? (optional)" aria-label="Details" @keydown.enter="log" /><el-button type="primary" @click="log">Log</el-button></div>
        <p class="faint small">Updates the last activity date and, where it applies, the connection.</p>
      </section>
      <section class="card pad"><h3>Details</h3><dl><div v-for="f in fields" :key="f.key"><dt>{{ f.label }}</dt><dd><InlineCell :key="lead.id + f.key" :lead="lead" :col="f" /></dd></div></dl></section>
      <section class="card pad"><h3>Notes</h3><el-input v-if="editing" v-model="notes" type="textarea" :autosize="{ minRows: 3, maxRows: 14 }" placeholder="For example: Request sent on 12/03/2026. Accepted on 14/03/2026. Country: UAE" aria-label="Notes" @blur="saveNotes" /><p v-else class="notes" :class="{ faint: !lead.notes }">{{ lead.notes || 'No notes yet.' }}</p></section>
      <section class="card pad"><div class="row between"><h3>Tasks</h3><el-button v-if="editing" size="small" @click="ui.task = { leadId: lead.id, ownerId: lead.ownerId }"><el-icon><IPlus /></el-icon><span>Add task</span></el-button></div><div v-if="tasks.length" class="list"><TaskRow v-for="t in tasks" :key="t.id" :task="t" hide-lead /></div><p v-else class="faint">No tasks for this lead.</p></section>
      <section class="card pad"><h3>Timeline</h3>
        <ol class="tl"><li v-for="e in showAll ? timeline : timeline.slice(0, 12)" :key="e.key"><span class="dot"><el-icon><component :is="e.icon" /></el-icon></span><div class="grow"><div class="strong">{{ e.title }}</div><p v-if="e.text" class="muted">{{ e.text }}</p><p v-if="e.to" class="muted small chg"><s>{{ e.from }}</s> <el-icon><IRight /></el-icon> {{ e.to }}</p><p class="faint small row"><span class="num">{{ e.meta || e.id ? fmtDate(e.day) : fmtDateTime(e.ts) }}</span><span v-if="e.meta">· {{ e.meta }}</span><PersonAvatar v-if="e.who" :id="e.who" name :size="16" /></p></div><button v-if="e.id && editing" class="icon-btn s" aria-label="Remove activity" @click="data.deleteActivity(e.id)"><el-icon><IClose /></el-icon></button></li></ol>
        <button v-if="timeline.length > 12 && !showAll" class="link small" @click="showAll = true">Show all {{ timeline.length }}</button>
      </section>
    </div>
  </el-drawer>
</template>
<style scoped>
.top { gap: 4px; } h1 { font-size: 22px; }
.facts { display: grid; grid-template-columns: 1.4fr 1fr 1fr 1fr; gap: 16px; align-items: start; } .facts > div { display: grid; gap: 6px; justify-items: start; min-width: 0; } .facts :deep(.el-select) { width: 100%; }
.late { color: var(--rose-ink); }
.contact { display: grid; border: 1px solid var(--line); border-radius: 10px; padding: 9px 14px; color: var(--ink); min-width: 170px; transition: border-color var(--ease), background var(--ease); } a.contact .small { color: var(--accent-ink); } a.contact:hover { background: var(--accent-soft); border-color: var(--accent-line); text-decoration: none; } span.contact .small { color: var(--ink-3); }
section.card { display: grid; gap: 12px; }
dl { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; } dl > div { display: grid; grid-template-columns: 110px minmax(0, 1fr); align-items: center; border-bottom: 1px solid var(--line); min-height: 42px; } dt { color: var(--ink-3); font-size: 13px; } dd { margin: 0; min-width: 0; }
.notes { white-space: pre-wrap; overflow-wrap: anywhere; }
.tl { list-style: none; margin: 0; padding: 0; } .tl li { display: flex; gap: 12px; padding-bottom: 16px; position: relative; } .tl li:not(:last-child)::before { content: ''; position: absolute; left: 13px; top: 28px; bottom: 0; width: 1px; background: var(--line); }
.dot { width: 27px; height: 27px; border-radius: 50%; background: var(--hover); color: var(--ink-2); display: grid; place-items: center; font-size: 13px; flex: none; } .chg { overflow-wrap: anywhere; } .chg .el-icon { vertical-align: -2px; }
@media (max-width: 640px) { .facts { grid-template-columns: 1fr 1fr; } dl { grid-template-columns: minmax(0, 1fr); } }
</style>
