<script setup>
import { useExplore } from '../stores/explore.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
const x = useExplore(), data = useData(), ui = useUi(), session = useSession()
async function manage(cmd, v) {
  if (cmd === 'open') return x.applyView(v)
  if (!(await session.requestEdit())) return
  if (cmd === 'new') ui.saveView = { name: '' }
  if (cmd === 'rename') ui.saveView = { id: v.id, name: v.name }
  if (cmd === 'update') data.put('views', { id: v.id, ...x.viewState() }, `Updated view “${v.name}”`)
  if (cmd === 'copy') { const { id, createdAt, updatedAt, ...rest } = v; void id; void createdAt; void updatedAt; data.put('views', { ...rest, name: `${v.name} copy`, pinned: false }, `Duplicated “${v.name}”`) }
  if (cmd === 'pin') data.put('views', { id: v.id, pinned: !v.pinned }, v.pinned ? `Unpinned “${v.name}”` : `Pinned “${v.name}”`)
  if (cmd === 'delete') data.remove('views', v.id, `Deleted view “${v.name}”`)
}
</script>
<template>
  <el-popover trigger="click" :width="300" placement="bottom-start">
    <template #reference><el-button><el-icon><IStar /></el-icon><span class="clip" style="max-width: 160px">{{ data.views.find((v) => v.id === x.activeView)?.name ?? 'Views' }}</span></el-button></template>
    <p v-if="!data.views.length" class="faint small" style="padding: 4px 6px 10px">Save the current filters, drill-down, sorting and columns to come back to them later.</p>
    <div v-for="v in data.views" :key="v.id" class="view"><button class="grow clip" :class="{ strong: v.id === x.activeView }" @click="manage('open', v)">{{ v.name }}</button>
      <button class="icon-btn s" :aria-label="v.pinned ? `Unpin ${v.name}` : `Pin ${v.name} to the sidebar`" :title="v.pinned ? 'Unpin' : 'Pin to sidebar'" @click="manage('pin', v)"><el-icon><IStarFilled v-if="v.pinned" style="color: var(--accent)" /><IStar v-else /></el-icon></button>
      <el-dropdown trigger="click" @command="(c) => manage(c, v)"><button class="icon-btn s" :aria-label="`More for ${v.name}`"><el-icon><IMoreFilled /></el-icon></button><template #dropdown><el-dropdown-menu><el-dropdown-item command="update">Save current state to this view</el-dropdown-item><el-dropdown-item command="rename">Rename</el-dropdown-item><el-dropdown-item command="copy">Duplicate</el-dropdown-item><el-dropdown-item command="delete" divided>Delete</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
    </div>
    <button class="link small" style="padding: 8px 6px 2px" @click="manage('new')">+ Save current view</button>
  </el-popover>
</template>
<style scoped>.view { display: flex; align-items: center; gap: 2px; border-radius: 8px; padding-left: 6px; } .view:hover { background: var(--hover); } .view > .grow { padding: 7px 0; }</style>
