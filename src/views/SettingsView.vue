<script setup>
import { computed, markRaw, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { useToasts } from '../stores/toasts.js'
import { readBackupHead } from '../lib/backup.js'
import { saveBlob } from '../lib/files.js'
import { fmtDateTime } from '../lib/dates.js'
import { fmtNum } from '../lib/metrics.js'
import BrandMark from '../components/BrandMark.vue'
const data = useData(), ui = useUi(), session = useSession(), toasts = useToasts(), router = useRouter()
const editing = computed(() => session.mode === 'edit')
const set = (c) => data.saveSettings(c)

async function logo(e) {
  const f = e.target.files[0]; e.target.value = ''
  if (!f) return
  if (f.size > 3e6) return toasts.error('That image is too large', 'Choose one under 3 MB.')
  const url = URL.createObjectURL(f)
  try {
    const img = new Image(); img.src = url; await img.decode()
    // Redrawn as PNG, so any format works in the PDF and nothing hidden in the file is kept.
    const k = Math.min(1, 800 / (img.width || 800), 320 / (img.height || 320)), c = document.createElement('canvas')
    c.width = Math.round((img.width || 800) * k); c.height = Math.round((img.height || 320) * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    set({ logo: c.toDataURL('image/png') })
  } catch { toasts.error('That image could not be read', 'Try a PNG, JPG or SVG.') } finally { URL.revokeObjectURL(url) }
}

const pass = ref(null), busy = ref(false)
async function askPass(kind) { if (await session.requestEdit()) pass.value = reactive({ kind, old: '', a: '', b: '', error: '' }) }
async function savePass() {
  const p = pass.value; p.error = ''
  if (p.kind !== 'remove') { if (p.a.length < 6) { p.error = 'Use at least 6 characters.'; return } if (p.a !== p.b) { p.error = 'The two entries are different.'; return } }
  busy.value = true
  try {
    if (session.lock && !(await session.checkPasscode(p.old))) { p.error = 'The current passcode is not right.'; return }
    if (p.kind === 'remove') await data.removePasscode(); else await data.setPasscode(p.a)
    toasts.success(p.kind === 'remove' ? 'Passcode removed' : 'Passcode saved', p.kind === 'remove' ? 'Data on this device is no longer encrypted.' : 'Your data is encrypted on this device.')
    pass.value = null
  } finally { busy.value = false }
}
async function backup() { if (!(await session.requestEdit())) return; busy.value = true; try { const text = await data.backup(); session.assertEdit(); saveBlob(new Blob([text], { type: 'application/json' }), `${data.settings.workspace} backup ${data.now}.northlead`) } finally { busy.value = false } }
const restore = ref(null), restoreInput = ref()
async function pickRestore() { if (await session.requestEdit()) restoreInput.value.click() }
async function readRestore(e) { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { restore.value = reactive({ head: markRaw(readBackupHead(await f.text())), code: '', error: '' }) } catch (x) { toasts.error('Could not open that file', x.message) } }
async function doRestore() { const r = restore.value; r.error = ''; busy.value = true; try { if (await data.restore(r.head, r.code)) { restore.value = null; toasts.success('Backup restored', `${fmtNum(data.leads.length)} leads`); router.push('/') } else r.error = 'That passcode does not open this backup.' } catch (x) { r.error = x.message } finally { busy.value = false } }
const wipe = ref(false), word = ref('')
async function askWipe() { if (await session.requestEdit()) { word.value = ''; wipe.value = true } }
const seg = reactive({})
const saveSeg = (s) => { const v = (seg[s.id] ?? '').trim(); if (seg[s.id] == null || v === (s.label || s.name)) return; data.saveSegment({ id: s.id, label: v === s.name ? '' : v }, `Renamed ${s.name}`) }
</script>
<template>
  <div class="page" style="max-width: 860px">
    <header class="page-head"><div><h1>Settings</h1><p>{{ editing ? 'Changes save as you make them.' : 'Switch to Edit to change these.' }}</p></div><el-button @click="router.push('/changes')"><el-icon><ITickets /></el-icon><span>Change log</span></el-button></header>
    <section class="card"><h2>Branding</h2><div class="set"><div><b>Name</b><p>Shown in the sidebar and on reports.</p></div><el-input :model-value="data.settings.workspace" :disabled="!editing" maxlength="40" aria-label="Name" @change="(v) => v.trim() && set({ workspace: v.trim() })" /></div>
      <div class="set"><div><b>Logo</b><p>PNG, JPG or SVG. Used in the sidebar and on report covers.</p></div><div class="row"><BrandMark :logo="data.settings.logo" :size="34" /><label class="el-button up" :class="{ 'is-disabled': !editing }"><input type="file" class="sr" accept="image/*" :disabled="!editing" @change="logo">Choose image</label><el-button v-if="data.settings.logo && editing" text @click="set({ logo: '' })">Remove</el-button></div></div></section>
    <section class="card"><h2>Reading your sheet</h2><div class="set"><div><b>Date order in notes</b><p>How 03/04/2026 is read.</p></div><el-segmented :model-value="data.settings.dateOrder" :disabled="!editing" :options="[{ label: '3 April (day first)', value: 'DMY' }, { label: '4 March (month first)', value: 'MDY' }]" @update:model-value="(v) => set({ dateOrder: v })" /></div>
      <div class="set"><div><b>Stamp today’s date when a status moves forward</b><p>Off: the last activity comes only from your notes and what you log. On: moving a lead to Contacted or a follow-up stage also sets its last activity to today.</p></div><el-switch :model-value="data.settings.stampActivity" :disabled="!editing" aria-label="Stamp today’s date" @update:model-value="(v) => set({ stampActivity: v })" /></div></section>
    <section class="card"><h2>Segments</h2><div v-for="s in data.segments" :key="s.id" class="set"><div><b>{{ s.name }}</b><p>Tab name in Excel. The display name can differ.</p></div><el-input :model-value="seg[s.id] ?? (s.label || s.name)" :disabled="!editing" :aria-label="`Display name for ${s.name}`" @update:model-value="(v) => (seg[s.id] = v)" @blur="saveSeg(s)" @keydown.enter="$event.target.blur()" /></div></section>
    <section class="card"><h2>Appearance</h2><div class="set"><div><b>Theme</b><p>Saved on this device.</p></div><el-segmented :model-value="ui.prefs.theme" :options="[{ label: 'Match device', value: 'system' }, { label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }]" @update:model-value="(v) => ui.setPref('theme', v)" /></div></section>
    <section class="card"><h2>Privacy and backup</h2>
      <div class="set"><div><b>Passcode lock</b><p>{{ session.lock ? 'On. Your data is encrypted with AES-256 and needs the passcode to open or edit.' : 'Off. Set one to encrypt everything stored in this browser. A forgotten passcode cannot be recovered.' }}</p></div><div class="row"><el-button @click="askPass(session.lock ? 'change' : 'set')">{{ session.lock ? 'Change' : 'Set passcode' }}</el-button><el-button v-if="session.lock" @click="askPass('remove')">Remove</el-button></div></div>
      <div class="set"><div><b>Backup</b><p>One file with every lead, person, task, view and setting. {{ session.lock ? 'Encrypted with your passcode.' : 'Not encrypted while no passcode is set.' }}</p></div><div class="row"><el-button :loading="busy" @click="backup">Download backup</el-button><el-button @click="pickRestore">Restore</el-button><input ref="restoreInput" type="file" class="sr" tabindex="-1" aria-hidden="true" accept=".northlead,.json" @change="readRestore"></div></div>
      <div class="set"><div><b>Delete all data</b><p>Removes everything from this browser for good.</p></div><el-button type="danger" plain @click="askWipe">Delete all data</el-button></div></section>
    <p class="faint small">Data lives only in this browser’s storage. Clearing site data removes it, so download a backup regularly.</p>

    <el-dialog :model-value="!!pass" :title="{ set: 'Set a passcode', change: 'Change passcode', remove: 'Remove passcode' }[pass?.kind]" width="410" append-to-body @close="pass = null"><form v-if="pass" class="stack" @submit.prevent="savePass">
      <el-input v-if="session.lock" v-model="pass.old" type="password" show-password placeholder="Current passcode" aria-label="Current passcode" autocomplete="current-password" /><template v-if="pass.kind !== 'remove'"><el-input v-model="pass.a" type="password" show-password placeholder="New passcode" aria-label="New passcode" autocomplete="new-password" /><el-input v-model="pass.b" type="password" show-password placeholder="Repeat new passcode" aria-label="Repeat new passcode" autocomplete="new-password" /><p class="muted small">Write it down somewhere safe. Without it, neither you nor anyone else can open this data.</p></template>
      <p v-if="pass.error" role="alert" class="er">{{ pass.error }}</p><div class="actions"><el-button @click="pass = null">Cancel</el-button><el-button type="primary" native-type="submit" :loading="busy">{{ pass.kind === 'remove' ? 'Remove passcode' : 'Save passcode' }}</el-button></div></form></el-dialog>
    <el-dialog :model-value="!!restore" title="Restore this backup?" width="430" append-to-body @close="restore = null"><form v-if="restore" class="stack" @submit.prevent="doRestore"><p>Made on {{ fmtDateTime(Date.parse(restore.head.createdAt)) }}. It <b>replaces</b> everything here now, including {{ fmtNum(data.leads.length) }} leads. This cannot be undone.</p><el-input v-if="restore.head.encrypted" v-model="restore.code" type="password" show-password placeholder="Passcode of the backup" aria-label="Passcode of the backup" /><p v-if="restore.error" role="alert" class="er">{{ restore.error }}</p><div class="actions"><el-button @click="restore = null">Cancel</el-button><el-button type="primary" native-type="submit" :loading="busy">Replace and restore</el-button></div></form></el-dialog>
    <el-dialog v-model="wipe" title="Delete all data?" width="430" append-to-body><form class="stack" @submit.prevent="word === 'DELETE' && data.deleteEverything()"><p>This permanently removes {{ fmtNum(data.leads.length) }} leads, {{ data.people.length }} people, all tasks, history, views and settings from this browser. Download a backup first if you might need them.</p><el-input v-model="word" placeholder="Type DELETE to confirm" aria-label="Type DELETE to confirm" /><div class="actions"><el-button @click="wipe = false">Cancel</el-button><el-button type="danger" native-type="submit" :disabled="word !== 'DELETE'">Delete everything</el-button></div></form></el-dialog>
  </div>
</template>
<style scoped>
section h2 { padding: 18px 20px 12px; font-size: 16px; } .set { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); gap: 24px; align-items: center; padding: 14px 20px; border-top: 1px solid var(--line); } .set > :last-child { justify-self: end; } .set > .el-input { width: 100%; } .set b { font-weight: 550; } .set p { color: var(--ink-2); font-size: 13px; } .up { cursor: pointer; } .up:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; } .er { color: var(--rose-ink); font-size: 13px; }
@media (max-width: 700px) { .set { grid-template-columns: 1fr; gap: 10px; } .set > :last-child { justify-self: start; } }
</style>
