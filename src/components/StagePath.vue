<script setup>
import { computed } from 'vue'
import { STATUSES } from '../lib/constants.js'
const props = defineProps({ status: { type: String, required: true }, editable: Boolean })
const emit = defineEmits(['change'])
const path = STATUSES.slice(0, 8), lost = STATUSES.slice(8)
const at = computed(() => path.findIndex((s) => s.value === props.status))
const isLost = computed(() => at.value < 0)
</script>
<template>
  <div>
    <ol class="path" :class="{ lost: isLost }">
      <li v-for="(s, i) in path" :key="s.value" :class="{ done: i < at, now: i === at, won: i === at && s.value === 'Converted' }">
        <button :disabled="!editable" :aria-current="i === at ? 'step' : undefined" :title="s.short" @click="i !== at && emit('change', s.value)"><el-icon v-if="i < at"><ICheck /></el-icon><span class="clip">{{ s.short }}</span></button>
      </li>
    </ol>
    <div v-if="editable || isLost" class="row" style="margin-top: 8px"><span class="faint small">Or close as</span><button v-for="s in lost" :key="s.value" class="close" :class="{ on: status === s.value }" :disabled="!editable" @click="status !== s.value && emit('change', s.value)">{{ s.short }}</button></div>
  </div>
</template>
<style scoped>
.path { list-style: none; margin: 0; padding: 0; display: flex; gap: 2px; }
li { flex: 1; min-width: 0; } li.now { flex: 1.9; }
.path button { width: 100%; height: 34px; padding: 0 8px 0 16px; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 12px; font-weight: 550; background: var(--hover); color: var(--ink-2); clip-path: polygon(0 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 0 100%, 9px 50%); transition: background var(--ease), color var(--ease); }
li:first-child button { clip-path: polygon(0 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 0 100%); border-radius: 9px 0 0 9px; padding-left: 10px; } li:last-child button { border-radius: 0 9px 9px 0; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 9px 50%); }
.path button:not(:disabled):hover { background: var(--accent-line); color: var(--ink); }
.done button { background: var(--accent-soft); color: var(--accent-ink); } .done button span { display: none; } .now button { background: var(--accent) !important; color: var(--on-accent) !important; font-weight: 650; } .won button { background: var(--green-ink) !important; color: var(--surface) !important; }
.close { font-size: 12.5px; font-weight: 550; padding: 3px 10px; border-radius: 7px; border: 1px solid var(--line); color: var(--ink-2); } .close:not(:disabled):hover { background: var(--hover); } .close.on { background: var(--rose-bg); color: var(--rose-ink); border-color: transparent; }
@media (max-width: 640px) { li:not(.now) button span { display: none; } }
</style>
