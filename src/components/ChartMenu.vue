<script setup>
import { nextTick, ref, watch } from 'vue'
import { useUi } from '../stores/ui.js'
import { useRouter } from 'vue-router'
import { useExplore } from '../stores/explore.js'
const ui = useUi(), x = useExplore(), router = useRouter()
const el = ref(), pos = ref({ left: 0, top: 0 })
let from
const actions = [
  { k: 'drill', label: 'Drill down', icon: 'IZoomIn' }, { k: 'filterBy', label: 'Filter by this', icon: 'IFilter' },
  { k: 'exclude', label: 'Exclude this', icon: 'IRemove' }, { k: 'records', label: 'View records', icon: 'ITickets' }, { k: 'list', label: 'List in Leads', icon: 'ICollection' }
]
watch(() => ui.menu, async (m) => {
  if (!m) return
  from = document.activeElement
  pos.value = { left: Math.min(m.x, innerWidth - 230) + 'px', top: Math.min(m.y, innerHeight - 256) + 'px' }
  await nextTick()
  el.value?.querySelector('button')?.focus()
})
function close() { ui.menu = null; from?.focus?.() }
function run(k) { const m = ui.menu; ui.menu = null; if (k === 'list') { x.drill({ conds: m.conds, label: m.label }); router.push('/leads') } else x[k]({ conds: m.conds, label: m.label }) }
function move(e, d) { const b = [...el.value.querySelectorAll('button')]; b[(b.indexOf(document.activeElement) + d + b.length) % b.length].focus(); e.preventDefault() }
</script>
<template>
  <Teleport to="body">
    <div v-if="ui.menu" class="veil" @pointerdown.self="close" @contextmenu.prevent="close">
      <div ref="el" class="menu" role="menu" :aria-label="ui.menu.label" :style="pos" @keydown.esc="close" @keydown.down="move($event, 1)" @keydown.up="move($event, -1)">
        <div class="head"><span class="clip">{{ ui.menu.label }}</span><b v-if="ui.menu.count != null" class="num">{{ ui.menu.count.toLocaleString('en-US') }}</b></div>
        <button v-for="a in actions" :key="a.k" role="menuitem" @click="run(a.k)"><el-icon><component :is="a.icon" /></el-icon>{{ a.label }}</button>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.veil { position: fixed; inset: 0; z-index: 4000; }
.menu { position: absolute; width: 216px; background: var(--pop); backdrop-filter: blur(26px) saturate(1.6); border: 1px solid var(--glass-line); border-radius: 16px; box-shadow: var(--shadow-2); padding: 6px; }
.head { display: flex; justify-content: space-between; gap: 10px; padding: 6px 10px 8px; font-size: 12.5px; color: var(--ink-2); border-bottom: 1px solid var(--line); margin-bottom: 6px; }
button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 10px; border-radius: 8px; }
button:hover, button:focus-visible { background: var(--hover); outline: none; }
.el-icon { color: var(--ink-3); }
</style>
