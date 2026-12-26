<script setup>
import { computed, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useExplore } from '../stores/explore.js'
import { useSession } from '../stores/session.js'
import { STATUSES } from '../lib/constants.js'
import OwnerPicker from './OwnerPicker.vue'
const data = useData(), ui = useUi(), x = useExplore(), session = useSession()
const n = computed(() => x.selected.size), ids = computed(() => [...x.selected])
const owner = ref(''), due = ref(null)
const clear = () => { x.selected = new Set() }
function assign(v) { owner.value = ''; data.assign(new Map(ids.value.map((i) => [i, v]))) }
const status = (v) => data.updateLeads(ids.value, { status: v }, { toast: true })
function follow(v) { due.value = null; if (v) data.updateLeads(ids.value, { nextFollowUpSet: v }, { toast: true }) }
async function del() {
  try { await ElMessageBox.confirm(`Their tasks and logged activity go with them. You can undo this until you close the app.`, `Delete ${n.value.toLocaleString()} lead${n.value === 1 ? '' : 's'}?`, { confirmButtonText: 'Delete', confirmButtonClass: 'el-button--danger', cancelButtonText: 'Keep' }) } catch { return }
  data.deleteLeads(ids.value); clear()
}
</script>
<template>
  <Transition name="fade">
    <div v-if="n" class="bulk" role="region" aria-label="Bulk actions">
      <b class="num">{{ n.toLocaleString() }} selected</b>
      <button v-if="n < x.visible.length" class="link small" @click="x.selected = new Set(x.visible.map((l) => l.id))">Select all {{ x.visible.length.toLocaleString() }}</button>
      <button class="link small" @click="clear">Clear</button>
      <template v-if="session.mode === 'edit'">
        <span class="sep" />
        <OwnerPicker :model-value="owner" :none="false" placeholder="Assign to… type a name" style="width: 200px" @update:model-value="assign" />
        <el-dropdown trigger="click" @command="(c) => (c === 'none' ? assign('') : (ui.assign = { scope: 'selected' }))"><button class="icon-btn" aria-label="More ways to assign"><el-icon><IMoreFilled /></el-icon></button><template #dropdown><el-dropdown-menu><el-dropdown-item command="split">Split between people…</el-dropdown-item><el-dropdown-item command="none">Remove owner</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
        <el-dropdown trigger="click" @command="status"><el-button><span>Status</span><el-icon style="margin-left: 6px"><IArrowDown /></el-icon></el-button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="s in STATUSES" :key="s.value" :command="s.value">{{ s.short }}</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
        <el-date-picker v-model="due" type="date" value-format="YYYY-MM-DD" format="D MMM YYYY" placeholder="Next follow-up" style="width: 150px" @change="follow" />
        <el-button @click="ui.exporter = { scope: 'selected' }"><el-icon><IDownload /></el-icon><span>Export</span></el-button>
        <button class="icon-btn" aria-label="Delete selected" title="Delete" @click="del"><el-icon><IDelete /></el-icon></button>
      </template>
      <button v-else class="link small" @click="session.requestEdit()">Switch to Edit to assign or change</button>
    </div>
  </Transition>
</template>
<style scoped>
.bulk { position: sticky; bottom: 20px; z-index: 15; align-self: center; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: var(--pop); backdrop-filter: blur(28px) saturate(1.6); border: 1px solid var(--line-strong); border-radius: 14px; box-shadow: var(--shadow-2); padding: 9px 14px; max-width: 100%; }
.sep { width: 1px; height: 20px; background: var(--line); }
</style>
