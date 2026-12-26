<script setup>
import { useToasts } from '../stores/toasts.js'
import { useExplore } from '../stores/explore.js'
const toasts = useToasts(), x = useExplore()
function undo(t) { toasts.dismiss(t.id); t.undo() }
</script>
<template>
  <div class="host" :class="{ up: x.selected.size }" aria-live="polite" role="status">
    <TransitionGroup name="fade">
      <div v-for="t in toasts.items" :key="t.id" class="toast" :class="t.tone">
        <el-icon class="i"><ICircleCheckFilled v-if="t.tone === 'success'" /><IWarningFilled v-else-if="t.tone === 'error'" /><IInfoFilled v-else /></el-icon>
        <div class="grow"><div class="strong">{{ t.title }}</div><div v-if="t.text" class="text">{{ t.text }}</div></div>
        <button v-if="t.undo" class="undo" @click="undo(t)">{{ t.undoLabel || 'Undo' }}</button>
        <button class="x" aria-label="Dismiss" @click="toasts.dismiss(t.id)"><el-icon><IClose /></el-icon></button>
      </div>
    </TransitionGroup>
  </div>
</template>
<style scoped>
.host { position: fixed; z-index: 9999; left: 50%; bottom: 24px; transform: translateX(-50%); display: grid; gap: 8px; width: min(440px, calc(100vw - 32px)); pointer-events: none; }
.host.up { bottom: 128px; }
.toast { pointer-events: auto; display: flex; align-items: flex-start; gap: 10px; background: #1b2140; color: #fff; border: 1px solid #2f3760; border-radius: 12px; padding: 12px 14px; box-shadow: var(--shadow-2); font-size: 13.5px; }
.text { color: #c4c9df; }
.i { margin-top: 2px; font-size: 16px; color: #a7b0d6; }
.success .i { color: #6ddb9b; } .error .i { color: #ff9db1; }
.undo { font-weight: 600; color: #b9b5ff; padding: 0 4px; }
.undo:hover { text-decoration: underline; }
.x { color: #9aa2c2; margin-top: 3px; }
</style>
