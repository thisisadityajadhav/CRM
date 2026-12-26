<script setup>
import { computed, ref } from 'vue'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { addDays } from '../lib/dates.js'
import TaskRow from '../components/TaskRow.vue'
import EmptyState from '../components/EmptyState.vue'
import PersonAvatar from '../components/PersonAvatar.vue'
const data = useData(), ui = useUi(), session = useSession()
const who = ref(ui.prefs.meId || '*'), show = ref('open')
const mine = computed(() => data.tasks.filter((t) => (who.value === '*' || t.ownerId === who.value) && (show.value === 'open' ? !t.done : t.done)))
const groups = computed(() => {
  const n = data.now, w = addDays(n, 7), list = mine.value
  if (show.value === 'done') return [{ t: 'Completed', list: [...list].sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)) }]
  return [{ t: 'Overdue', list: list.filter((t) => t.due && t.due < n) }, { t: 'Today', list: list.filter((t) => t.due === n) }, { t: 'Next 7 days', list: list.filter((t) => t.due > n && t.due <= w) }, { t: 'Later', list: list.filter((t) => t.due > w) }, { t: 'No date', list: list.filter((t) => !t.due) }]
})
async function add() { if (await session.requestEdit()) ui.task = { ownerId: who.value === '*' ? '' : who.value } }
</script>
<template>
  <div class="page" style="max-width: 1000px">
    <header class="page-head"><div><h1>{{ who !== '*' && who === ui.prefs.meId ? 'My Tasks' : 'Tasks' }}</h1><p>{{ mine.length }} {{ show === 'open' ? 'open' : 'completed' }}</p></div><div class="row wrap"><el-select v-model="who" style="width: 190px" aria-label="Whose tasks"><el-option value="*" label="Everyone" /><el-option v-for="p in data.activePeople" :key="p.id" :value="p.id" :label="p.id === ui.prefs.meId ? `${p.name} (me)` : p.name"><PersonAvatar :id="p.id" name :size="20" /></el-option></el-select><el-segmented v-model="show" :options="[{ label: 'Open', value: 'open' }, { label: 'Done', value: 'done' }]" /><el-button type="primary" @click="add"><el-icon><IPlus /></el-icon><span>Add task</span></el-button></div></header>
    <div v-if="!mine.length" class="card"><EmptyState icon="Finished" :title="show === 'open' ? 'Nothing to do' : 'Nothing completed yet'" :text="show === 'open' ? 'Tasks have an owner, a due date and a priority, and can belong to a lead.' : ''" /></div>
    <template v-for="g in groups" v-else :key="g.t"><section v-if="g.list.length" class="card pad"><h3>{{ g.t }} <span class="faint num">{{ g.list.length }}</span></h3><div class="list" style="margin-top: 8px"><TaskRow v-for="t in g.list.slice(0, 200)" :key="t.id" :task="t" /></div></section></template>
  </div>
</template>
