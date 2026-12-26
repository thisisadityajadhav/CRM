<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../stores/session.js'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import SideNav from './SideNav.vue'
import TopBar from './TopBar.vue'
import CommandPalette from './CommandPalette.vue'
import LeadDrawer from './LeadDrawer.vue'
import RecordsDrawer from './RecordsDrawer.vue'
import ChartMenu from './ChartMenu.vue'
import EditPrompt from './EditPrompt.vue'
import AddLeadDialog from './AddLeadDialog.vue'
import TaskDialog from './TaskDialog.vue'
import AssignDialog from './AssignDialog.vue'
import ExportDialog from './ExportDialog.vue'
import SaveViewDialog from './SaveViewDialog.vue'

const session = useSession(), data = useData(), ui = useUi(), route = useRoute(), router = useRouter()
const editing = computed(() => session.mode === 'edit')

function keys(e) {
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
  if (mod && k === 'k') { e.preventDefault(); ui.palette = !ui.palette; return }
  const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable
  if (!mod || typing || !editing.value) return
  if (k === 'z') { e.preventDefault(); if (e.shiftKey) data.redo(); else data.undo() }
  if (k === 'y') { e.preventDefault(); data.redo() }
}
onMounted(() => addEventListener('keydown', keys))
onBeforeUnmount(() => removeEventListener('keydown', keys))
</script>

<template>
  <a class="skip" href="#main" @click.prevent="$refs.main.focus()">Skip to content</a>
  <div class="shell" :class="{ slim: !ui.prefs.sidebar }" :style="{ '--top-h': editing ? '101px' : '60px' }">
    <SideNav class="side" />
    <el-drawer v-model="ui.nav" direction="ltr" size="280px" :with-header="false" class="nav-drawer"><SideNav drawer @go="ui.nav = false" /></el-drawer>
    <div class="body">
      <TopBar />
      <Transition name="fade">
        <div v-if="editing" class="banner" role="status">
          <el-icon><IEditPen /></el-icon>
          <span class="grow"><b>Edit mode.</b> <span class="hint">Changes save on this device as you make them. Returns to Read only after 10 idle minutes.</span></span>
          <button :disabled="!data.undoStack.length" :title="data.undoStack.at(-1)?.action" @click="data.undo()"><el-icon><IRefreshLeft /></el-icon> Undo</button>
          <button :disabled="!data.redoStack.length" :title="data.redoStack.at(-1)?.action" @click="data.redo()"><el-icon><IRefreshRight /></el-icon> Redo</button>
          <button class="log" @click="router.push('/changes')"><el-icon><ITickets /></el-icon> <span>Change log</span></button>
        </div>
      </Transition>
      <main id="main" ref="main" tabindex="-1">
        <RouterView v-slot="{ Component }"><component :is="Component" :key="route.name + (route.params.id ?? '')" /></RouterView>
      </main>
    </div>
  </div>
  <CommandPalette />
  <LeadDrawer />
  <RecordsDrawer />
  <ChartMenu />
  <EditPrompt />
  <AddLeadDialog v-if="ui.addLead" />
  <TaskDialog v-if="ui.task" />
  <AssignDialog v-if="ui.assign" />
  <ExportDialog v-if="ui.exporter" />
  <SaveViewDialog v-if="ui.saveView" />
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 264px minmax(0, 1fr); min-height: 100vh; transition: grid-template-columns 200ms; }
.shell.slim { grid-template-columns: 82px minmax(0, 1fr); }
.side { position: sticky; top: 12px; height: calc(100vh - 24px); margin: 12px 0 12px 12px; border: 1px solid var(--glass-line); border-radius: 22px; box-shadow: var(--shadow-1); }
.body { min-width: 0; display: flex; flex-direction: column; }
main { flex: 1; min-width: 0; outline: none; }
.skip { position: fixed; left: 12px; top: -60px; z-index: 10000; background: var(--accent); color: var(--on-accent); padding: 8px 14px; border-radius: 8px; }
.skip:focus { top: 12px; }
.banner { position: sticky; top: 60px; z-index: 19; display: flex; align-items: center; gap: 10px; height: 41px; padding: 0 32px; background: var(--edit-bg); color: var(--edit-ink); border-bottom: 1px solid var(--edit-line); font-size: 13px; }
.banner button { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; padding: 4px 8px; border-radius: 7px; }
.banner button:hover:not(:disabled) { background: color-mix(in srgb, var(--edit-ink) 10%, transparent); }
.banner button:disabled { opacity: 0.45; }
@media (max-width: 960px) { .shell, .shell.slim { grid-template-columns: minmax(0, 1fr); } .side { display: none; } .banner { padding: 0 16px; } .hint, .log span { display: none; } }
</style>
<style>
.nav-drawer .el-drawer__body { padding: 0; }
</style>
