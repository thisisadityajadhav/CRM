<script setup>
/** Assign by tab, by the current filters, or by selection: to one typed name, or split between people. */
import { computed, reactive, ref } from 'vue'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { useExplore } from '../stores/explore.js'
import { countBy } from '../lib/dims.js'
import { fmtNum } from '../lib/metrics.js'
import OwnerPicker from './OwnerPicker.vue'
import PersonAvatar from './PersonAvatar.vue'
const ui = useUi(), data = useData(), x = useExplore()
const init = ui.assign
const scope = ref(init.scope ?? 'view'), tabs = ref(init.tabs ?? []), onlyFree = ref(false)
const how = ref('one'), who = ref(''), team = ref([]), map = reactive({})
const scopes = computed(() => [
  ...(init.ids ? [{ value: 'ids', label: init.label || 'These records', n: init.ids.length }] : []),
  { value: 'view', label: x.active ? 'Current filters' : 'All leads', n: x.visible.length },
  { value: 'tabs', label: 'Whole tabs', n: null },
  ...(x.selected.size ? [{ value: 'selected', label: 'Selected rows', n: x.selected.size }] : [])
])
const pool = computed(() => {
  let l = scope.value === 'ids' ? init.ids.map((i) => data.leadById.get(i)).filter(Boolean) : scope.value === 'selected' ? data.leads.filter((k) => x.selected.has(k.id)) : scope.value === 'tabs' ? data.leads.filter((k) => tabs.value.includes(k.segmentId)) : x.visible
  return onlyFree.value ? l.filter((k) => !k.ownerId) : l
})
const owned = computed(() => pool.value.filter((l) => l.ownerId).length)
const groups = computed(() => (['segment', 'sector'].includes(how.value) ? countBy(pool.value, how.value, data.ctx, { ordered: how.value === 'segment' }) : []))
const tabCounts = computed(() => new Map(countBy(data.leads, 'segment', data.ctx).map((r) => [r.value, r.count])))
/** Hand the largest sectors out first, each to whoever has the fewest so far. */
function spread() {
  if (!team.value.length) return
  const load = new Map(team.value.map((p) => [p, 0]))
  for (const g of [...groups.value].sort((a, b) => b.count - a.count)) { const p = [...load].sort((a, b) => a[1] - b[1])[0][0]; map[how.value + g.value] = p; load.set(p, load.get(p) + g.count) }
}
const result = computed(() => {
  const m = new Map()
  if (how.value === 'one') { if (who.value) for (const l of pool.value) m.set(l.id, who.value) }
  else if (how.value === 'round') { if (team.value.length) pool.value.forEach((l, i) => m.set(l.id, team.value[i % team.value.length])) }
  else for (const l of pool.value) { const p = map[how.value + (how.value === 'segment' ? l.segmentId : l.sector || '')]; if (p) m.set(l.id, p) }
  return m
})
const nameOf = (p) => (p.startsWith('new:') ? p.slice(4) : data.ctx.people.get(p)?.name ?? '')
const split = computed(() => { const c = new Map(); for (const p of result.value.values()) c.set(p, (c.get(p) ?? 0) + 1); return [...c] })
function save() {
  const names = split.value.map(([p]) => nameOf(p))
  data.assign(result.value, (n) => `Assigned ${fmtNum(n)} lead${n === 1 ? '' : 's'} to ${names.length > 2 ? `${names.length} people` : names.join(' and ')}`)
  ui.assign = null; x.selected = new Set()
}
const addTo = (v) => { if (v) { if (!team.value.includes(v)) team.value = [...team.value, v] } }
</script>
<template>
  <el-dialog model-value title="Assign leads" width="580" append-to-body @close="ui.assign = null">
    <div class="stack">
      <section><h4>Which leads</h4>
        <el-segmented v-model="scope" :options="scopes" block><template #default="{ item }"><span class="clip">{{ item.label }}<span v-if="item.n != null" class="faint num" style="margin-left: 6px">{{ fmtNum(item.n) }}</span></span></template></el-segmented>
        <div v-if="scope === 'tabs'" class="tabs"><el-checkbox-group v-model="tabs"><el-checkbox v-for="s in data.segments" :key="s.id" :value="s.id" :disabled="!tabCounts.get(s.id)">{{ s.label || s.name }} <span class="faint num">{{ fmtNum(tabCounts.get(s.id) ?? 0) }}</span></el-checkbox></el-checkbox-group></div>
        <p v-if="scope === 'view' && x.applied.length" class="faint small">{{ x.applied.join(' · ') }}</p>
        <el-checkbox v-model="onlyFree">Only leads without an owner</el-checkbox>
      </section>
      <section><h4>Assign to</h4>
        <el-segmented v-model="how" :options="[{ label: 'One person', value: 'one' }, { label: 'Round-robin', value: 'round' }, { label: 'By segment', value: 'segment' }, { label: 'By sector', value: 'sector' }]" block />
        <OwnerPicker v-if="how === 'one'" v-model="who" :none="false" placeholder="Type the person’s name" />
        <template v-else>
          <div class="row wrap"><span v-for="p in team" :key="p" class="chip"><PersonAvatar v-if="!p.startsWith('new:')" :id="p" :size="18" />{{ nameOf(p) }}<button :aria-label="`Remove ${nameOf(p)}`" @click="team = team.filter((t) => t !== p)"><el-icon><IClose /></el-icon></button></span><OwnerPicker model-value="" :none="false" placeholder="Add a person" style="width: 180px" @update:model-value="addTo" /><button v-if="data.activePeople.length > team.length" class="link small" @click="team = [...new Set([...team, ...data.activePeople.map((p) => p.id)])]">Add everyone</button></div>
          <template v-if="how !== 'round'">
            <button class="link small" style="justify-self: start" :disabled="!team.length" @click="spread">Share out evenly</button>
            <div class="scroll list map"><div v-for="g in groups" :key="g.value" class="row"><span class="grow clip">{{ g.label }}</span><span class="faint num small">{{ fmtNum(g.count) }}</span><el-select v-model="map[how + g.value]" size="small" clearable placeholder="Leave as is" style="width: 180px" :aria-label="`Owner for ${g.label}`"><el-option v-for="p in new Set([...team, ...data.activePeople.map((k) => k.id)])" :key="p" :value="p" :label="nameOf(p)" /></el-select></div></div>
          </template>
        </template>
      </section>
      <div class="sum"><template v-if="result.size"><b class="num">{{ fmtNum(result.size) }} lead{{ result.size === 1 ? '' : 's' }}</b><span v-for="[p, n] in split" :key="p"> · {{ nameOf(p) }} <b class="num">{{ fmtNum(n) }}</b></span><p v-if="owned && !onlyFree" class="small">{{ fmtNum(owned) }} of these already have an owner, who will be replaced.</p></template><span v-else>{{ pool.length ? 'Type a name to continue.' : 'No leads in this choice.' }}</span></div>
      <div class="actions"><el-button @click="ui.assign = null">Cancel</el-button><el-button type="primary" :disabled="!result.size" @click="save">Assign {{ result.size ? fmtNum(result.size) : '' }}</el-button></div>
    </div>
  </el-dialog>
</template>
<style scoped>
section { display: grid; gap: 10px; } h4 { font: 600 13px/1.4 var(--body); letter-spacing: 0; color: var(--ink-2); }
.tabs .el-checkbox-group { display: grid; gap: 8px; } .map { max-height: 240px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; } .map .row { padding: 7px 0; }
.sum { background: var(--hover); border-radius: 10px; padding: 11px 14px; } .sum p { color: var(--amber-ink); }
.chip { display: inline-flex; align-items: center; gap: 6px; background: var(--hover); border-radius: 8px; padding: 4px 8px; font-size: 13px; font-weight: 500; } .chip button { display: grid; place-items: center; color: var(--ink-3); }
</style>
