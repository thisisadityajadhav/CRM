<script setup>
import { computed, ref } from 'vue'
import { COLUMNS, COLUMN_BY_KEY, DEFAULT_COLUMNS } from '../lib/columns.js'
import { useUi } from '../stores/ui.js'
const ui = useUi()
const on = computed(() => ui.prefs.columns ?? DEFAULT_COLUMNS)
const list = computed(() => [...on.value.map((k) => COLUMN_BY_KEY[k]).filter(Boolean), ...COLUMNS.filter((c) => !on.value.includes(c.key))])
const toggle = (k) => ui.setPref('columns', on.value.includes(k) ? on.value.filter((x) => x !== k) : [...on.value, k])
const drag = ref('')
function place(k, before) { if (!k || k === before || !on.value.includes(before)) return; const a = on.value.filter((x) => x !== k); a.splice(a.indexOf(before), 0, k); ui.setPref('columns', a) }
function shift(k, d) { const a = [...on.value], i = a.indexOf(k), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; ui.setPref('columns', a) }
</script>
<template>
  <el-popover trigger="click" :width="290" placement="bottom-end">
    <template #reference><el-button><el-icon><IOperation /></el-icon><span>Columns</span></el-button></template>
    <div class="scroll" style="max-height: 380px">
      <div v-for="c in list" :key="c.key" class="c" :draggable="on.includes(c.key)" @dragstart="drag = c.key" @dragover.prevent @drop.prevent="place(drag, c.key)">
        <el-checkbox :model-value="on.includes(c.key)" :disabled="c.key === 'company'" @change="toggle(c.key)">{{ c.label }}</el-checkbox>
        <span v-if="on.includes(c.key)" class="row mv" style="gap: 0"><button class="icon-btn s" :aria-label="`Move ${c.label} earlier`" @click="shift(c.key, -1)"><el-icon><ITop /></el-icon></button><button class="icon-btn s" :aria-label="`Move ${c.label} later`" @click="shift(c.key, 1)"><el-icon><IBottom /></el-icon></button></span>
      </div>
    </div>
    <div class="row between" style="border-top: 1px solid var(--line); padding-top: 10px; margin-top: 6px"><button class="link small" @click="ui.setPref('columns', null)">Reset columns</button><el-checkbox :model-value="ui.prefs.density === 'compact'" @change="(v) => ui.setPref('density', v ? 'compact' : 'comfortable')">Compact rows</el-checkbox></div>
  </el-popover>
</template>
<style scoped>
.c { display: flex; align-items: center; justify-content: space-between; min-height: 32px; padding: 0 6px; border-radius: 7px; } .c:hover { background: var(--hover); } .c[draggable='true'] { cursor: grab; }
.mv { opacity: 0.35; } .c:hover .mv, .mv:focus-within { opacity: 1; }
</style>
