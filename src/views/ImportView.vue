<script setup>
import { computed, onMounted, ref, shallowRef, triggerRef } from 'vue'
import { useRouter } from 'vue-router'
import { useSession } from '../stores/session.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { readWorkbook } from '../lib/xlsx.js'
import { parseWorkbook, planImport } from '../lib/importer.js'
import { b64 } from '../lib/crypto.js'
import { FIELD_LABELS, STATUS_BY_VALUE } from '../lib/constants.js'
import { fmtDate, isISO } from '../lib/dates.js'
import { fmtNum } from '../lib/metrics.js'
import EmptyState from '../components/EmptyState.vue'
defineProps({ first: Boolean })
const session = useSession(), data = useData(), ui = useUi(), router = useRouter()
const over = ref(false), busy = ref(''), error = ref(''), plan = shallowRef(null), parsed = shallowRef(null), input = ref(), tab = ref('')
const editing = computed(() => session.mode === 'edit')

async function take(file) {
  if (!file) return
  error.value = ''
  if (!/\.xls[xm]$/i.test(file.name)) { error.value = /\.xls$/i.test(file.name) ? 'This is the older .xls format. In Excel choose Save As, pick .xlsx, and try again.' : 'Please choose an Excel workbook (.xlsx).'; return }
  // Uploading changes data, so it needs Edit mode. The file is kept while the passcode is entered.
  if (!(await session.requestEdit())) return
  busy.value = file.name
  try {
    const buffer = await file.arrayBuffer()
    const copy = b64(buffer)
    const p = parseWorkbook(await readWorkbook(buffer), { segments: data.segments, people: data.people, order: data.settings.dateOrder, now: data.now })
    if (!p.sheets.length) throw new Error('none')
    const file2 = { name: file.name, b64: copy, savedAt: Date.now(), sheets: p.sheets.map((s) => ({ name: s.sheet, segmentId: s.segment.id, layout: s.segment.layout, headerRow: s.headerRow, cols: s.cols, lastRow: s.lastRow, width: s.width })) }
    plan.value = { ...planImport(p, [...data.store.leads.values()], { fileName: file.name }), file: file2 }
    parsed.value = p
    tab.value = p.sheets.find((s) => s.rows.length)?.segment.id ?? p.sheets[0].segment.id
  } catch (e) {
    error.value = e.message === 'none' ? 'No tab in this workbook has the expected headers. Each tab needs a header row with a Company column.' : 'This file could not be read. It may be damaged or protected with a password.'
    if (e.message !== 'none') console.warn(e)
  } finally { busy.value = ''; if (input.value) input.value.value = '' }
}
onMounted(() => { if (ui.pendingFile) { take(ui.pendingFile); ui.pendingFile = null } })
const drop = (e) => { over.value = false; take(e.dataTransfer.files[0]) }
const sheet = computed(() => plan.value?.segments.find((s) => s.segment.id === tab.value))
const cols = computed(() => ['company', 'sector', 'contact1', 'linkedin1', 'designation', 'status', 'notes'].filter((k) => k !== 'notes' || sheet.value?.fields.includes('notes')))
const totals = computed(() => { const p = plan.value; return { rows: p.segments.reduce((n, s) => n + s.rows.length, 0), companies: new Set(parsed.value.sheets.flatMap((s) => s.rows.map((r) => data.companyKey(r.company)).filter(Boolean))).size, isUpdate: data.leads.length > 0 } })
const show = (f, v) => (v == null || v === '' ? 'empty' : f === 'status' ? STATUS_BY_VALUE[v]?.short ?? v : f === 'ownerId' ? data.ctx.people.get(v)?.name ?? plan.value.people.find((p) => p.id === v)?.name : isISO(v) ? fmtDate(v) : v)
const choose = (c, side) => { c.choice = side; triggerRef(plan) }
const chooseAll = (side) => { plan.value.conflicts.forEach((c) => { c.choice = side }); triggerRef(plan) }
const limit = ref(50)
const cleaned = (p) => { plan.value = null; parsed.value = null; void p }
function commit() { data.applyImport(plan.value); cleaned(); router.push('/') }
</script>
<template>
  <div class="page imp">
    <template v-if="!plan">
      <div class="hero"><h1>{{ first ? 'Bring in your leads' : 'Import a workbook' }}</h1><p class="muted">{{ first ? 'Upload your Excel tracker. Every tab becomes its own segment, and nothing leaves this browser.' : 'Upload a newer version of your tracker. Your edits and assignments stay, and you see any conflicts first.' }}</p></div>
      <label class="drop" :class="{ over, busy }" @dragover.prevent="over = true" @dragleave.prevent="over = false" @drop.prevent.stop="drop">
        <input ref="input" type="file" class="sr" accept=".xlsx,.xlsm" :disabled="!!busy" @change="take($event.target.files[0])">
        <span class="art"><el-icon :size="30" :class="{ 'is-loading': busy }"><ILoading v-if="busy" /><IUploadFilled v-else /></el-icon></span>
        <span class="h">{{ busy ? `Reading ${busy}…` : over ? 'Drop to preview' : 'Drop your Excel file here' }}</span>
        <span class="muted">{{ busy ? 'Large files take a few seconds.' : 'or click to choose one. You see a preview before anything is saved.' }}</span>
      </label>
      <p v-if="error" class="err" role="alert"><el-icon><IWarningFilled /></el-icon>{{ error }}</p>
      <div class="facts"><div><el-icon><IFiles /></el-icon><b>Tabs stay separate</b><span class="muted">Master, Pharma, Startup Who Got Funding, Business Targeting Internationa and Leadership Movment Tracker.</span></div><div><el-icon><IMagicStick /></el-icon><b>Only your data</b><span class="muted">Every lead comes from your sheet. Owner stays blank until you assign someone.</span></div><div><el-icon><ILock /></el-icon><b>Private by design</b><span class="muted">Stored in this browser only. Set a passcode in Settings to encrypt it.</span></div></div>
    </template>
    <template v-else>
      <header class="page-head"><div><h1>Check before importing</h1><p>{{ plan.fileName }}</p></div><div class="row"><el-button @click="cleaned">Cancel</el-button><el-button type="primary" :disabled="!editing" @click="commit">{{ totals.isUpdate ? 'Apply update' : `Import ${fmtNum(plan.add.length)} leads` }}</el-button></div></header>
      <div class="nums card"><div><b class="num">{{ fmtNum(totals.rows) }}</b><span>leads in file</span></div><div><b class="num">{{ fmtNum(totals.companies) }}</b><span>unique companies</span></div><div><b class="num">{{ fmtNum(plan.add.length) }}</b><span>new</span></div><template v-if="totals.isUpdate"><div><b class="num">{{ fmtNum(plan.updatedCount) }}</b><span>updated</span></div><div><b class="num">{{ fmtNum(plan.unchanged) }}</b><span>unchanged</span></div><div :class="{ hot: plan.conflicts.length }"><b class="num">{{ fmtNum(plan.conflicts.length) }}</b><span>conflicts</span></div></template></div>
      <p v-if="plan.people.length" class="info"><el-icon><IAvatar /></el-icon>The Owner column names people who are not on your team yet. They will be added: {{ plan.people.map((p) => p.name).join(', ') }}.</p>
      <p v-if="plan.missing.length" class="info"><el-icon><IInfoFilled /></el-icon>{{ fmtNum(plan.missing.length) }} lead{{ plan.missing.length === 1 ? ' is' : 's are' }} in the CRM but not in this file. They are kept.</p>
      <section v-if="plan.conflicts.length" class="card">
        <header class="row wrap pad" style="padding-bottom: 12px"><div class="grow"><h2>Conflicts</h2><p class="muted">You and the file both changed these. Your value is kept unless you choose the file’s.</p></div><el-button size="small" @click="chooseAll('mine')">Keep all mine</el-button><el-button size="small" @click="chooseAll('theirs')">Take all from file</el-button></header>
        <div class="list"><div v-for="c in plan.conflicts.slice(0, limit)" :key="c.key" class="cf"><div><span class="strong">{{ c.company || 'Unnamed' }}</span><span class="faint small"> · {{ FIELD_LABELS[c.field] }}</span></div><div class="pick" role="radiogroup" :aria-label="`${c.company} ${FIELD_LABELS[c.field]}`"><button v-for="s in ['mine', 'theirs']" :key="s" role="radio" :aria-checked="c.choice === s" :class="{ on: c.choice === s }" @click="choose(c, s)"><span class="faint small">{{ s === 'mine' ? 'Yours' : 'In the file' }}</span><span class="val">{{ show(c.field, c[s]) }}</span></button></div></div></div>
        <button v-if="plan.conflicts.length > limit" class="link pad" @click="limit += 100">Show more ({{ fmtNum(plan.conflicts.length - limit) }} left)</button>
      </section>
      <section class="card">
        <div class="tabs scroll" role="tablist"><button v-for="s in plan.segments" :key="s.segment.id" role="tab" :aria-selected="tab === s.segment.id" :class="{ on: tab === s.segment.id }" @click="tab = s.segment.id">{{ s.segment.name }}<span class="num faint">{{ fmtNum(s.rows.length) }}</span></button></div>
        <template v-if="sheet"><p class="muted small meta">Headers found on row {{ sheet.headerRow }}. {{ fmtNum(sheet.rows.length) }} leads, {{ fmtNum(sheet.companies) }} unique companies<template v-if="sheet.empty">, {{ fmtNum(sheet.empty) }} empty rows ignored</template>.<template v-if="sheet.segment.isNew"> This tab is new and becomes its own segment.</template></p>
          <p v-if="sheet.unknownStatus.length" class="info in"><el-icon><IWarningFilled /></el-icon>These statuses were not recognised and are set to Not contacted: {{ sheet.unknownStatus.map(([v, n]) => `“${v}” (${n})`).join(', ') }}</p>
          <div v-if="sheet.rows.length" class="scroll"><table><thead><tr><th>Row</th><th v-for="c in cols" :key="c">{{ FIELD_LABELS[c] }}</th></tr></thead><tbody><tr v-for="r in sheet.rows.slice(0, 12)" :key="r.row"><td class="faint num">{{ r.row }}</td><td v-for="c in cols" :key="c"><div class="clip" :title="String(r[c] ?? '')">{{ c === 'status' ? STATUS_BY_VALUE[r.status ?? 'Not contacted'].short : r[c] || '–' }}</div></td></tr></tbody></table></div>
          <EmptyState v-else small title="This tab is empty" text="It stays in the sidebar, ready for leads." /><p v-if="sheet.rows.length > 12" class="faint small meta">First 12 of {{ fmtNum(sheet.rows.length) }} rows</p></template>
      </section>
      <p v-if="parsed.skipped.length" class="faint small">Skipped tabs: {{ parsed.skipped.map((s) => `${s.name} (${s.reason.toLowerCase()})`).join(', ') }}</p>
    </template>
  </div>
</template>
<style scoped>
.imp { max-width: 1080px; margin: 0 auto; width: 100%; }
.hero { text-align: center; padding: 40px 0 8px; display: grid; gap: 8px; justify-items: center; } .hero h1 { font-size: 32px; letter-spacing: -0.03em; } .hero p { max-width: 520px; font-size: 15px; }
.drop { display: grid; justify-items: center; gap: 6px; padding: 64px 24px; border: 1.5px dashed var(--line-strong); border-radius: 20px; background: var(--surface); cursor: pointer; transition: border-color var(--ease), background var(--ease), transform var(--ease); text-align: center; } .drop:hover, .drop:focus-within { border-color: var(--accent); } .drop.over { border-color: var(--accent); background: var(--accent-soft); transform: scale(1.006); }
.art { width: 68px; height: 68px; border-radius: 20px; background: var(--accent-soft); color: var(--accent-ink); display: grid; place-items: center; margin-bottom: 12px; } .drop .h { font: 700 19px/1.3 var(--head); letter-spacing: -0.02em; }
.err, .info { display: flex; gap: 8px; align-items: flex-start; padding: 11px 14px; border-radius: 10px; background: var(--rose-bg); color: var(--rose-ink); } .info { background: var(--amber-bg); color: var(--amber-ink); } .info.in { margin: 0 20px 12px; } .err .el-icon, .info .el-icon { margin-top: 3px; }
.facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; padding: 16px 8px; } .facts div { display: grid; gap: 4px; align-content: start; font-size: 13.5px; } .facts .el-icon { color: var(--accent); font-size: 18px; margin-bottom: 4px; }
.nums { display: flex; flex-wrap: wrap; } .nums div { flex: 1; min-width: 110px; padding: 16px 20px; display: grid; } .nums b { font: 700 24px/1.2 var(--head); letter-spacing: -0.02em; } .nums span { color: var(--ink-2); font-size: 13px; } .hot b { color: var(--amber-ink); }
.cf { padding: 12px 20px; display: grid; grid-template-columns: 240px 1fr; gap: 16px; align-items: center; border-top: 1px solid var(--line); } .pick { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; min-width: 0; } .pick button { border: 1px solid var(--line); border-radius: 9px; padding: 7px 12px; display: grid; min-width: 0; transition: background var(--ease), border-color var(--ease); } .pick .on { border-color: var(--accent); background: var(--accent-soft); } .val { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.tabs { display: flex; gap: 4px; padding: 10px 12px 0; border-bottom: 1px solid var(--line); } .tabs button { white-space: nowrap; padding: 8px 12px 10px; font-weight: 550; color: var(--ink-2); border-bottom: 2px solid transparent; display: flex; gap: 8px; } .tabs .on { color: var(--accent-ink); border-color: var(--accent); }
.meta { padding: 12px 20px; } table { border-collapse: collapse; width: 100%; font-size: 13px; } th { text-align: left; font-weight: 600; color: var(--ink-2); font-size: 12.5px; background: var(--surface-2); white-space: nowrap; } th, td { padding: 8px 12px; border-top: 1px solid var(--line); } td .clip { max-width: 210px; } th:first-child, td:first-child { padding-left: 20px; }
@media (max-width: 760px) { .facts { grid-template-columns: 1fr; } .cf { grid-template-columns: 1fr; gap: 8px; } .hero h1 { font-size: 26px; } }
</style>
