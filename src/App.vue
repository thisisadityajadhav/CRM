<script setup>
import { computed, onBeforeUnmount, onMounted, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from './stores/session.js'
import { useData } from './stores/data.js'
import { useUi } from './stores/ui.js'
import { useToasts } from './stores/toasts.js'
import { today } from './lib/dates.js'
import AppShell from './components/AppShell.vue'
import LockScreen from './components/LockScreen.vue'
import ToastHost from './components/ToastHost.vue'

const session = useSession(), data = useData(), ui = useUi(), toasts = useToasts(), route = useRoute()

async function boot() {
  try {
    await ui.init()
    if (await session.init()) { await data.load(); session.phase = 'ready' }
  } catch (e) {
    session.error = String(e?.message ?? e)
    session.phase = 'error'
  }
}
async function unlocked() { await data.load(); session.phase = 'ready' }

watchEffect(() => {
  document.documentElement.classList.toggle('dark', ui.dark)
  document.querySelector('meta[name=theme-color]').content = ui.dark ? '#0f1220' : '#f7f7f4'
})
watchEffect(() => { document.title = [route.meta.title, session.phase === 'ready' ? data.settings.workspace : 'Northlead'].filter(Boolean).join(' · ') })
watch(() => session.mode, (m) => { if (m === 'read') ui.closeEditors() })
watch(() => session.idleNotice, () => toasts.info('Back to Read only', 'Edit mode ended after 10 minutes without activity.'))

const onInput = () => session.activity()
const clock = setInterval(() => { const t = today(); if (t !== data.now) data.now = t }, 30_000)
const onLeave = (e) => { if (data.saving) e.preventDefault() }
const events = ['pointerdown', 'keydown', 'wheel', 'touchstart']
onMounted(() => {
  boot()
  events.forEach((e) => addEventListener(e, onInput, { passive: true, capture: true }))
  addEventListener('beforeunload', onLeave)
  // A file dropped outside the upload area must not replace the app.
  for (const e of ['dragover', 'drop']) addEventListener(e, (x) => { if (x.dataTransfer?.types?.includes('Files')) x.preventDefault() })
})
onBeforeUnmount(() => { clearInterval(clock); events.forEach((e) => removeEventListener(e, onInput, { capture: true })); removeEventListener('beforeunload', onLeave) })
const phase = computed(() => session.phase)
</script>

<template>
  <el-config-provider :button="{ autoInsertSpace: false }">
    <AppShell v-if="phase === 'ready'" />
    <LockScreen v-else-if="phase === 'locked'" @unlocked="unlocked" />
    <div v-else-if="phase === 'error'" class="boot" role="alert">
      <h1>Your data could not be opened</h1>
      <p class="muted">This browser refused access to its local storage. Private windows and strict privacy settings can cause this. Nothing has been deleted.</p>
      <p class="faint small">{{ session.error }}</p>
    </div>
    <div v-else class="boot" aria-busy="true"><div class="skeleton" style="width: 200px; height: 20px" /><div class="skeleton" style="width: 320px; height: 14px" /></div>
    <ToastHost />
  </el-config-provider>
</template>

<style scoped>
.boot { min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 12px; text-align: center; padding: 24px; max-width: 520px; margin: auto; }
</style>
