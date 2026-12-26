<script setup>
import { nextTick, onMounted, ref } from 'vue'
import { useSession } from '../stores/session.js'
import BrandMark from './BrandMark.vue'

const emit = defineEmits(['unlocked'])
const session = useSession()
const code = ref(''), wrong = ref(false), busy = ref(false), input = ref()
onMounted(() => nextTick(() => input.value?.focus()))
async function submit() {
  if (!code.value || busy.value) return
  busy.value = true; wrong.value = false
  if (await session.unlock(code.value)) emit('unlocked')
  else { wrong.value = true; code.value = ''; busy.value = false; nextTick(() => input.value?.focus()) }
}
</script>

<template>
  <main class="lock">
    <form class="card box" @submit.prevent="submit">
      <BrandMark :size="40" />
      <h1>Welcome back</h1>
      <p class="muted">Enter your passcode to decrypt the data on this device.</p>
      <el-input ref="input" v-model="code" type="password" show-password size="large" placeholder="Passcode" aria-label="Passcode" autocomplete="current-password" />
      <p v-if="wrong" class="wrong" role="alert">That passcode did not work. Please try again.</p>
      <el-button type="primary" size="large" native-type="submit" :loading="busy" :disabled="!code">Unlock</el-button>
      <p class="faint small">The passcode is never stored, so it cannot be recovered.</p>
    </form>
  </main>
</template>

<style scoped>
.lock { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
.box { width: 100%; max-width: 392px; padding: 36px 32px; display: grid; gap: 12px; box-shadow: var(--shadow-2); }
.box h1 { margin-top: 10px; }
.box p + .el-input { margin-top: 8px; }
.wrong { color: var(--rose-ink); font-size: 13px; }
</style>
