<script setup>
import { nextTick, ref, watch } from 'vue'
import { useSession } from '../stores/session.js'
const session = useSession()
const code = ref(''), wrong = ref(false), busy = ref(false), input = ref()
watch(() => session.askEdit, (v) => { if (v) { code.value = ''; wrong.value = false; nextTick(() => setTimeout(() => input.value?.focus(), 60)) } })
async function submit() {
  if (!code.value || busy.value) return
  busy.value = true
  wrong.value = !(await session.confirmEdit(code.value))
  busy.value = false
  if (wrong.value) { code.value = ''; input.value?.focus() }
}
</script>
<template>
  <el-dialog :model-value="!!session.askEdit" title="Switch to Edit mode" width="400" append-to-body @close="session.cancelEdit()">
    <form @submit.prevent="submit">
      <p class="muted" style="margin-bottom: 14px">Enter your passcode to make changes.</p>
      <el-input ref="input" v-model="code" type="password" show-password placeholder="Passcode" aria-label="Passcode" autocomplete="current-password" />
      <p v-if="wrong" role="alert" style="color: var(--rose-ink); margin-top: 8px; font-size: 13px">That passcode did not work. Please try again.</p>
      <div class="actions" style="margin-top: 20px"><el-button @click="session.cancelEdit()">Cancel</el-button><el-button type="primary" native-type="submit" :loading="busy" :disabled="!code">Start editing</el-button></div>
    </form>
  </el-dialog>
</template>
