<script setup>
import { computed, reactive, ref } from 'vue'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { PRIORITIES } from '../lib/constants.js'
import PersonAvatar from './PersonAvatar.vue'
const ui = useUi(), data = useData()
const t = reactive({ title: '', leadId: '', ownerId: '', due: '', priority: 'Medium', detail: '', ...ui.task })
const tried = ref(false), q = ref('')
const found = computed(() => { const s = q.value.trim().toLowerCase(); const list = s ? data.leads.filter((l) => l.search.includes(s)).slice(0, 30) : data.leads.slice(0, 30); const cur = data.leadById.get(t.leadId); return cur && !list.includes(cur) ? [cur, ...list] : list })
function save() { tried.value = true; if (!t.title.trim()) return; data.saveTask({ ...t, title: t.title.trim(), due: t.due ?? '', ownerId: t.ownerId ?? '', leadId: t.leadId ?? '' }); ui.task = null }
</script>
<template>
  <el-dialog model-value :title="t.id ? 'Edit task' : 'Add task'" width="500" append-to-body @close="ui.task = null">
    <el-form label-position="top" @submit.prevent="save">
      <el-form-item label="Task" required :error="tried && !t.title.trim() ? 'Say what needs doing' : ''"><el-input v-model="t.title" autofocus placeholder="For example: Send the deck" /></el-form-item>
      <div class="two">
        <el-form-item label="Owner"><el-select v-model="t.ownerId" clearable placeholder="Nobody yet"><el-option v-for="p in data.activePeople" :key="p.id" :value="p.id" :label="p.name"><PersonAvatar :id="p.id" name :size="20" /></el-option></el-select></el-form-item>
        <el-form-item label="Due date"><el-date-picker v-model="t.due" type="date" value-format="YYYY-MM-DD" format="D MMM YYYY" style="width: 100%" /></el-form-item>
        <el-form-item label="Priority"><el-segmented v-model="t.priority" :options="PRIORITIES.map((p) => p.value)" block /></el-form-item>
        <el-form-item label="Lead"><el-select v-model="t.leadId" clearable filterable remote :remote-method="(s) => (q = s)" placeholder="Search leads"><el-option v-for="l in found" :key="l.id" :value="l.id" :label="data.ctx.leadName(l.id)" /></el-select></el-form-item>
      </div>
      <el-form-item label="Details"><el-input v-model="t.detail" type="textarea" :rows="3" /></el-form-item>
      <div class="actions"><el-button @click="ui.task = null">Cancel</el-button><el-button type="primary" native-type="submit">{{ t.id ? 'Save' : 'Add task' }}</el-button></div>
    </el-form>
  </el-dialog>
</template>
<style scoped>.two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; } .two .el-select, .two .el-segmented { width: 100%; }</style>
