<script setup>
import { computed, ref, watch } from 'vue'
import { COLUMN_BY_KEY, DEFAULT_COLUMNS, sortLeads } from '../lib/columns.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { useSession } from '../stores/session.js'
import InlineCell from './InlineCell.vue'
import EmptyState from './EmptyState.vue'
const props = defineProps({ leads: { type: Array, required: true }, selectable: Boolean, columns: { type: Array, default: null }, pageSize: { type: Number, default: 0 }, local: Boolean })
const data = useData(), ui = useUi(), x = useExplore(), session = useSession()
// `local` tables keep their own sorting; the main table shares it with saved views and exports.
const own = ref({ key: '', dir: 'asc' })
const sort = computed({ get: () => (props.local ? own.value : x.sort), set: (v) => { if (props.local) own.value = v; else x.sort = v } })
const cols = computed(() => (props.columns ?? ui.prefs.columns ?? DEFAULT_COLUMNS).map((k) => COLUMN_BY_KEY[k]).filter(Boolean))
const sorted = computed(() => sortLeads(props.leads, sort.value, data.ctx))
const page = ref(1)
const size = computed({ get: () => props.pageSize || ui.prefs.pageSize, set: (v) => ui.setPref('pageSize', v) })
const pages = computed(() => Math.max(1, Math.ceil(sorted.value.length / size.value)))
watch(() => [props.leads.length, size.value], () => { if (page.value > pages.value) page.value = 1 })
const rows = computed(() => sorted.value.slice((page.value - 1) * size.value, page.value * size.value))
const sel = computed(() => x.selected)
const pageState = computed(() => { const n = rows.value.filter((r) => sel.value.has(r.id)).length; return { all: n > 0 && n === rows.value.length, some: n > 0 && n < rows.value.length } })
function togglePage(v) { const s = new Set(sel.value); for (const r of rows.value) v ? s.add(r.id) : s.delete(r.id); x.selected = s }
let last = null
function toggle(id, e) {
  const s = new Set(sel.value), add = !s.has(id)
  const ids = rows.value.map((r) => r.id), a = ids.indexOf(last), b = ids.indexOf(id)
  if (e?.shiftKey && a >= 0) for (const i of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) add ? s.add(i) : s.delete(i)
  else add ? s.add(id) : s.delete(id)
  last = id; x.selected = s
}
const open = (row) => ui.openLead(row.id, sorted.value.map((l) => l.id))
const onSort = ({ prop, order }) => { sort.value = order ? { key: prop, dir: order === 'descending' ? 'desc' : 'asc' } : { key: '', dir: 'asc' } }
</script>
<template>
  <div class="card tbl" :class="{ compact: ui.prefs.density === 'compact' }">
    <EmptyState v-if="!leads.length" icon="Search" title="No leads match" text="Remove a filter or go back a level to see more."><el-button v-if="x.active && !local" @click="x.clear()">Clear all filters</el-button></EmptyState>
    <template v-else>
      <el-table :key="cols.map((c) => c.key).join() + session.mode" :data="rows" row-key="id" :default-sort="sort.key ? { prop: sort.key, order: sort.dir === 'desc' ? 'descending' : 'ascending' } : undefined" :row-class-name="({ row }) => (selectable && sel.has(row.id) ? 'is-selected-row' : '')" @sort-change="onSort" @row-click="open">
        <el-table-column v-if="selectable" width="44" fixed>
          <template #header><el-checkbox :model-value="pageState.all" :indeterminate="pageState.some" aria-label="Select this page" @change="togglePage" /></template>
          <template #default="{ row }"><span class="ck" @click.stop="toggle(row.id, $event)"><el-checkbox :model-value="sel.has(row.id)" :aria-label="`Select ${row.company}`" @click.stop.prevent="toggle(row.id, $event)" /></span></template>
        </el-table-column>
        <el-table-column v-for="(c, i) in cols" :key="c.key" :prop="c.key" :label="c.label" :min-width="c.width" :fixed="i === 0 && c.fixed ? 'left' : false" sortable="custom" :align="c.align">
          <template #default="{ row }">
            <div v-if="c.key === 'company'" class="row co"><InlineCell :lead="row" :col="c" class="strong" /><button class="icon-btn s go" :aria-label="`Open ${row.company || 'lead'}`" title="Open" @click.stop="open(row)"><el-icon><IArrowRight /></el-icon></button></div>
            <InlineCell v-else :lead="row" :col="c" />
          </template>
        </el-table-column>
      </el-table>
      <footer v-if="sorted.length > 10 || !local" class="row between wrap">
        <span class="muted small num">{{ ((page - 1) * size + 1).toLocaleString() }}–{{ Math.min(page * size, sorted.length).toLocaleString() }} of {{ sorted.length.toLocaleString() }}</span>
        <div class="row"><el-select v-if="!pageSize" v-model="size" size="small" style="width: 108px" aria-label="Rows per page"><el-option v-for="n in [25, 50, 100, 200]" :key="n" :value="n" :label="`${n} rows`" /></el-select><el-pagination v-if="pages > 1" v-model:current-page="page" background size="small" layout="prev, pager, next" :pager-count="5" :page-size="size" :total="sorted.length" /></div>
      </footer>
    </template>
  </div>
</template>
<style scoped>
.tbl { overflow: hidden; }
footer { padding: 10px 14px; border-top: 1px solid var(--line); }
.tbl :deep(.el-table__row) { cursor: pointer; }
.co { gap: 2px; } .go { opacity: 0; } .tbl :deep(.el-table__row:hover) .go, .go:focus-visible { opacity: 1; }
.ck { display: grid; place-items: center; height: 32px; }
@media (hover: none) { .go { opacity: 1; } }
</style>
