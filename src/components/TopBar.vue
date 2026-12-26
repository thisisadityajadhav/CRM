<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useSession } from '../stores/session.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'

const session = useSession(), data = useData(), ui = useUi(), router = useRouter()
const mac = /mac|iphone|ipad/i.test(navigator.userAgent)
const mode = computed({ get: () => session.mode, set: (m) => (m === 'edit' ? session.requestEdit() : session.exitEdit()) })
const themes = { system: ['IMonitor', 'Match device'], light: ['ISunny', 'Light'], dark: ['IMoon', 'Dark'] }
async function add(kind) {
  if (!(await session.requestEdit())) return
  if (kind === 'lead') ui.addLead = {}
  if (kind === 'task') ui.task = { ownerId: ui.prefs.meId || '' }
  if (kind === 'person') router.push('/team?add=1')
  if (kind === 'import') router.push('/import')
}
</script>

<template>
  <header class="bar">
    <button class="icon-btn burger" aria-label="Open menu" @click="ui.nav = true"><el-icon><IMenu /></el-icon></button>
    <button class="search" @click="ui.palette = true">
      <el-icon><ISearch /></el-icon><span class="grow clip">Search or jump to…</span><kbd>{{ mac ? '⌘' : 'Ctrl' }} K</kbd>
    </button>
    <div class="grow" />
    <span class="saved faint small" aria-live="polite">{{ data.saving ? 'Saving…' : '' }}</span>
    <el-segmented v-model="mode" :options="[{ label: 'Read only', value: 'read' }, { label: 'Edit', value: 'edit' }]" aria-label="Mode" class="mode" :class="{ editing: mode === 'edit' }">
      <template #default="{ item }"><span class="row" style="gap: 6px"><el-icon><IView v-if="item.value === 'read'" /><IEditPen v-else /></el-icon><span class="mode-label">{{ item.label }}</span></span></template>
    </el-segmented>
    <el-dropdown trigger="click" @command="(t) => ui.setPref('theme', t)">
      <button class="icon-btn" aria-label="Theme"><el-icon><IMoon v-if="ui.dark" /><ISunny v-else /></el-icon></button>
      <template #dropdown><el-dropdown-menu><el-dropdown-item v-for="(t, k) in themes" :key="k" :command="k"><el-icon><component :is="t[0]" /></el-icon>{{ t[1] }}<el-icon v-if="ui.prefs.theme === k" style="margin-left: auto; padding-left: 12px"><ICheck /></el-icon></el-dropdown-item></el-dropdown-menu></template>
    </el-dropdown>
    <el-button v-if="session.mode === 'edit'" type="primary" @click="add('lead')"><el-icon><IPlus /></el-icon><span class="add-label">Add lead</span></el-button>
    <el-dropdown v-if="session.mode === 'edit'" trigger="click" @command="add">
      <button class="icon-btn" aria-label="More to add"><el-icon><IArrowDown /></el-icon></button>
      <template #dropdown><el-dropdown-menu><el-dropdown-item command="task"><el-icon><IFinished /></el-icon>Add task</el-dropdown-item><el-dropdown-item command="person"><el-icon><IAvatar /></el-icon>Add person</el-dropdown-item><el-dropdown-item command="import"><el-icon><IUpload /></el-icon>Import Excel</el-dropdown-item></el-dropdown-menu></template>
    </el-dropdown>
  </header>
</template>

<style scoped>
.bar { position: sticky; top: 0; z-index: 20; height: 60px; display: flex; align-items: center; gap: 10px; padding: 0 32px; background: color-mix(in srgb, var(--canvas) 88%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--line); }
.search { display: flex; align-items: center; gap: 9px; width: min(340px, 42vw); height: 36px; padding: 0 9px 0 12px; border: 1px solid var(--line); background: var(--surface); border-radius: 9px; color: var(--ink-3); transition: border-color var(--ease); }
.search:hover { border-color: var(--line-strong); }
.burger { display: none; }
.mode.editing { --el-segmented-item-selected-bg-color: var(--edit-bg); --el-segmented-item-selected-color: var(--edit-ink); }
@media (max-width: 960px) { .bar { padding: 0 12px; gap: 6px; } .burger { display: grid; } .search { width: 38px; padding: 0; justify-content: center; } .search span, .search kbd { display: none; } }
@media (max-width: 560px) { .mode-label, .add-label, .saved { display: none; } }
</style>
