<script setup>
import { computed, ref } from 'vue'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { useSession } from '../stores/session.js'
import { useExplore } from '../stores/explore.js'
import { useToasts } from '../stores/toasts.js'
import { COLUMNS, DEFAULT_COLUMNS, sortLeads } from '../lib/columns.js'
import { buildSheets, planSheetUpdate, toCSV } from '../lib/exporter.js'
import { updateOriginal, writeWorkbook } from '../lib/xlsx.js'
import { saveAs, saveBlob, XLSX } from '../lib/files.js'
import { unb64 } from '../lib/crypto.js'
import { fmtNum } from '../lib/metrics.js'
const ui = useUi(), data = useData(), session = useSession(), x = useExplore(), toasts = useToasts()
const init = ui.exporter
const kind = ref(init.kind ?? 'export'), format = ref('xlsx'), scope = ref(init.scope ?? 'view'), busy = ref(false), withTasks = ref(false)
const cols = ref([...(ui.prefs.columns ?? DEFAULT_COLUMNS)])
const scopes = computed(() => [
  ...(init.ids ? [{ value: 'ids', label: 'These records' }] : []), { value: 'view', label: 'Current view' },
  { value: 'selected', label: 'Selected rows', disabled: !x.selected.size }, { value: 'all', label: 'Everything' }
])
const leads = computed(() => {
  const l = scope.value === 'ids' ? init.ids.map((i) => data.leadById.get(i)).filter(Boolean) : scope.value === 'selected' ? data.leads.filter((k) => x.selected.has(k.id)) : scope.value === 'all' ? data.leads : x.visible
  return sortLeads(l, x.sort, data.ctx)
})
const segs = computed(() => new Set(leads.value.map((l) => l.segmentId)).size)
const ordered = computed(() => COLUMNS.filter((c) => cols.value.includes(c.key)).map((c) => c.key))
const applied = computed(() => (scope.value === 'all' ? [] : scope.value === 'ids' ? [`Records: ${init.label}`, ...x.applied] : x.applied))
const stamp = computed(() => `${data.settings.workspace} leads ${data.now}`)
const update = computed(() => (data.sourceFile ? planSheetUpdate({ file: data.sourceFile, leads: data.leads, ctx: data.ctx }) : null))

async function run() {
  session.assertEdit()
  busy.value = true
  try {
    if (kind.value === 'update') {
      const r = await saveAs(async () => { const out = await updateOriginal({ buffer: unb64(data.sourceFile.b64).buffer, edits: JSON.parse(JSON.stringify(update.value.edits)) }); session.assertEdit(); return new Blob([out], { type: XLSX }) }, data.sourceFile.name.replace(/\.xls[mx]$/i, '') + '.xlsx')
      if (r === 'cancelled') return
      toasts.success(r === 'saved' ? 'Your sheet is updated' : 'Updated sheet downloaded', `${fmtNum(update.value.owners)} leads carry an owner.`)
    } else {
      const sheets = JSON.parse(JSON.stringify(buildSheets({ leads: leads.value, columns: ordered.value, ctx: data.ctx, scope: scopes.value.find((s) => s.value === scope.value).label, applied: applied.value, tasks: withTasks.value ? data.tasks : null })))
      if (format.value === 'xlsx') { const out = await writeWorkbook(sheets); session.assertEdit(); saveBlob(new Blob([out], { type: XLSX }), `${stamp.value}.xlsx`) }
      else {
        // A CSV holds one table, so tabs become separate files inside one zip.
        const { default: JSZip } = await import('jszip')
        const zip = new JSZip()
        for (const s of sheets) zip.file(`${s.name}.csv`, toCSV(s))
        const out = await zip.generateAsync({ type: 'blob' }); session.assertEdit(); saveBlob(out, `${stamp.value} CSV.zip`)
      }
      toasts.success('Export ready', `${fmtNum(leads.value.length)} leads`)
    }
    ui.exporter = null
  } finally { busy.value = false }
}
</script>
<template>
  <el-dialog model-value title="Export" width="600" append-to-body @close="ui.exporter = null">
    <div class="stack">
      <el-segmented v-model="kind" block :options="[{ label: 'New file', value: 'export' }, { label: 'Update my sheet', value: 'update', disabled: !data.sourceFile }]" />
      <template v-if="kind === 'update'">
        <p>Writes your work back into <b>{{ data.sourceFile.name }}</b>. An <b>Owner</b> column is added or filled on every tab, and cells you changed here are updated. Everything else in the workbook stays as it was.</p>
        <dl><div><dt>Leads with an owner</dt><dd class="num">{{ fmtNum(update.owners) }}</dd></div><div><dt>Cells you changed</dt><dd class="num">{{ fmtNum(update.changed) }}</dd></div><div><dt>Leads added here, placed at the end of their tab</dt><dd class="num">{{ fmtNum(update.added) }}</dd></div></dl>
        <p class="faint small">In Chrome and Edge you can choose the original file to replace it. Other browsers download an updated copy. Close the file in Excel first. Leads deleted here stay in the sheet.</p>
      </template>
      <template v-else>
        <section><h4>Rows</h4><el-segmented v-model="scope" :options="scopes" block /></section>
        <section><div class="row between"><h4>Columns</h4><span class="row"><button class="link small" @click="cols = COLUMNS.map((c) => c.key)">All</button><button class="link small" @click="cols = [...(ui.prefs.columns ?? DEFAULT_COLUMNS)]">As in table</button></span></div><el-checkbox-group v-model="cols" class="cols"><el-checkbox v-for="c in COLUMNS" :key="c.key" :value="c.key">{{ c.label }}</el-checkbox></el-checkbox-group></section>
        <section><h4>Format</h4><el-segmented v-model="format" :options="[{ label: 'Excel', value: 'xlsx' }, { label: 'CSV (zip)', value: 'csv' }]" /><el-checkbox v-model="withTasks">Include tasks</el-checkbox></section>
        <div class="sum"><b class="num">{{ fmtNum(leads.length) }} row{{ leads.length === 1 ? '' : 's' }}</b> in {{ segs }} {{ format === 'csv' ? 'file' : 'tab' }}{{ segs === 1 ? '' : 's' }}, plus one listing the applied filters<template v-if="applied.length">: {{ applied.join(' · ') }}</template>.</div>
      </template>
      <div class="actions"><el-button @click="ui.exporter = null">Cancel</el-button><el-button type="primary" :loading="busy" :disabled="kind === 'export' && (!leads.length || !cols.length)" @click="run">{{ kind === 'update' ? 'Update sheet' : `Export ${fmtNum(leads.length)} rows` }}</el-button></div>
    </div>
  </el-dialog>
</template>
<style scoped>
section { display: grid; gap: 10px; } h4 { font: 600 13px/1.4 var(--body); letter-spacing: 0; color: var(--ink-2); }
.cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .cols .el-checkbox { margin: 0; }
.sum { background: var(--hover); border-radius: 10px; padding: 11px 14px; }
dl { margin: 0; border: 1px solid var(--line); border-radius: 10px; } dl > div { display: flex; justify-content: space-between; padding: 9px 14px; } dl > div + div { border-top: 1px solid var(--line); } dd { font-weight: 600; margin: 0; } dt { color: var(--ink-2); }
@media (max-width: 560px) { .cols { grid-template-columns: 1fr 1fr; } }
</style>
