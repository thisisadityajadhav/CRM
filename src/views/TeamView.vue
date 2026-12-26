<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useData } from '../stores/data.js'
import { useUi } from '../stores/ui.js'
import { useSession } from '../stores/session.js'
import { PERSON_COLORS } from '../lib/constants.js'
import { fmtNum, personStats } from '../lib/metrics.js'
import PersonAvatar from '../components/PersonAvatar.vue'
import EmptyState from '../components/EmptyState.vue'
const data = useData(), ui = useUi(), session = useSession(), route = useRoute(), router = useRouter()
const editing = computed(() => session.mode === 'edit')
const stats = computed(() => data.people.map((p) => personStats(data.leads, data.tasks, p, data.now)).sort((a, b) => b.person.active - a.person.active))
const free = computed(() => data.leads.filter((l) => !l.ownerId).length)
const form = ref(null), tried = ref(false)
async function edit(p) { if (!(await session.requestEdit())) return; tried.value = false; form.value = reactive(p ? { ...p } : { name: '', email: '', role: '', dailyTarget: null, color: PERSON_COLORS[data.people.length % PERSON_COLORS.length] }) }
const dupe = computed(() => form.value && data.people.some((p) => p.id !== form.value.id && p.name.trim().toLowerCase() === form.value.name.trim().toLowerCase()))
function save() { tried.value = true; const f = form.value; if (!f.name.trim() || dupe.value) return; data.savePerson({ ...f, name: f.name.trim(), dailyTarget: f.dailyTarget || null }); form.value = null }
onMounted(() => { if (route.query.add) { router.replace('/team'); edit() } })
async function assign() { if (await session.requestEdit()) ui.assign = { scope: 'tabs', tabs: [] } }
</script>
<template>
  <div class="page">
    <header class="page-head"><div><h1>Team</h1><p class="num">{{ data.activePeople.length }} active · {{ fmtNum(free) }} leads unassigned</p></div><div class="row"><el-button v-if="data.leads.length" @click="assign"><el-icon><IUser /></el-icon><span>Assign leads</span></el-button><el-button v-if="data.people.length" type="primary" @click="edit()"><el-icon><IPlus /></el-icon><span>Add person</span></el-button></div></header>
    <div v-if="!data.people.length" class="card"><EmptyState icon="Avatar" title="Nobody here yet" text="Add people here, or just type a name when you assign leads and they join the team."><el-button type="primary" @click="edit()">Add person</el-button></EmptyState></div>
    <div v-else class="cards">
      <article v-for="s in stats" :key="s.person.id" class="card pad" :class="{ off: !s.person.active }">
        <header class="row"><PersonAvatar :id="s.person.id" :size="40" /><div class="grow"><button class="name clip" @click="router.push(`/team/${s.person.id}`)">{{ s.person.name }}</button><p class="faint small clip">{{ s.person.active ? s.person.role || s.person.email || 'No role set' : 'Deactivated' }}</p></div>
          <el-dropdown trigger="click" @command="(c) => c === 'me' ? ui.setPref('meId', ui.prefs.meId === s.person.id ? '' : s.person.id) : c === 'edit' ? edit(s.person) : data.savePerson({ ...s.person, active: !s.person.active })"><button class="icon-btn s" :aria-label="`Options for ${s.person.name}`"><el-icon><IMoreFilled /></el-icon></button><template #dropdown><el-dropdown-menu><el-dropdown-item command="me">{{ ui.prefs.meId === s.person.id ? 'This is not me' : 'This is me' }}</el-dropdown-item><el-dropdown-item command="edit">Edit</el-dropdown-item><el-dropdown-item v-if="editing" command="toggle">{{ s.person.active ? 'Deactivate' : 'Reactivate' }}</el-dropdown-item></el-dropdown-menu></template></el-dropdown></header>
        <span v-if="ui.prefs.meId === s.person.id" class="me">You</span>
        <dl><div><dt>Leads</dt><dd class="num">{{ fmtNum(s.total) }}</dd></div><div><dt>Overdue</dt><dd class="num" :class="{ late: s.overdue }">{{ fmtNum(s.overdue) }}</dd></div><div><dt>Converted</dt><dd class="num">{{ fmtNum(s.converted) }}</dd></div></dl>
        <div v-if="s.person.dailyTarget"><div class="row between small"><span class="muted">Today</span><span class="num">{{ s.today }} of {{ s.person.dailyTarget }}</span></div><el-progress :percentage="Math.min(100, (s.today / s.person.dailyTarget) * 100)" :show-text="false" :stroke-width="6" /></div>
        <p v-else class="faint small">No daily target set</p>
      </article>
    </div>
    <el-dialog :model-value="!!form" :title="form?.id ? 'Edit person' : 'Add person'" width="460" append-to-body @close="form = null">
      <el-form v-if="form" label-position="top" @submit.prevent="save">
        <el-form-item label="Name" required :error="tried && !form.name.trim() ? 'Enter a name' : dupe ? 'Someone with this name already exists' : ''"><el-input v-model="form.name" autofocus /></el-form-item>
        <el-form-item label="Email"><el-input v-model="form.email" type="email" /></el-form-item>
        <div class="two"><el-form-item label="Role"><el-input v-model="form.role" /></el-form-item><el-form-item label="Daily lead target"><el-input-number v-model="form.dailyTarget" :min="0" :max="999" controls-position="right" style="width: 100%" placeholder="None" /></el-form-item></div>
        <el-form-item label="Colour"><div class="row wrap" role="radiogroup"><button v-for="c in PERSON_COLORS" :key="c" type="button" role="radio" :aria-checked="form.color === c" :aria-label="`Colour ${c}`" class="sw" :class="{ on: form.color === c }" :style="{ background: c }" @click="form.color = c" /></div></el-form-item>
        <div class="actions"><el-button @click="form = null">Cancel</el-button><el-button type="primary" native-type="submit">Save</el-button></div>
      </el-form>
    </el-dialog>
  </div>
</template>
<style scoped>
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 16px; } article { display: grid; gap: 16px; align-content: start; position: relative; } article header { gap: 12px; } .off { opacity: 0.65; }
.name { font: 650 15.5px/1.3 var(--head); display: block; max-width: 100%; } .name:hover { text-decoration: underline; } .me { position: absolute; right: 52px; top: 22px; font-size: 12px; font-weight: 600; background: var(--accent-soft); color: var(--accent-ink); border-radius: 6px; padding: 1px 7px; }
dl { display: grid; grid-template-columns: repeat(3, 1fr); margin: 0; } dt { color: var(--ink-3); font-size: 12.5px; } dd { margin: 0; font: 700 20px/1.3 var(--head); } .late { color: var(--rose-ink); }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; } .sw { width: 28px; height: 28px; border-radius: 50%; } .sw.on { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent); }
</style>
