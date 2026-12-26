<script setup>
import { computed, reactive, ref } from 'vue'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { STATUSES } from '../lib/constants.js'
import { companyKey, safeUrl } from '../lib/derive.js'
import OwnerPicker from './OwnerPicker.vue'
const ui = useUi(), data = useData()
const f = reactive({ company: '', segmentId: data.segments[0]?.id, sector: '', contact1: '', linkedin1: '', designation: '', status: 'Not contacted', ownerId: '', notes: '', ...ui.addLead })
const tried = ref(false)
const sectors = computed(() => [...new Set(data.leads.map((l) => l.sector).filter(Boolean))].sort())
const dupes = computed(() => { const k = companyKey(f.company); return k ? data.leads.filter((l) => l.companyKey === k) : [] })
const badUrl = computed(() => f.linkedin1 && !safeUrl(f.linkedin1))
function save() {
  tried.value = true
  if (!f.company.trim() || badUrl.value) return
  const { ownerId, ...v } = f
  const typed = ownerId.startsWith('new:')
  const id = data.addLead({ ...v, company: v.company.trim(), linkedin1: safeUrl(v.linkedin1), ownerId: typed ? '' : ownerId })
  if (typed) data.assign(new Map([[id, ownerId]]))
  ui.addLead = null; ui.openLead(id)
}
</script>
<template>
  <el-dialog model-value title="Add lead" width="600" append-to-body @close="ui.addLead = null">
    <el-form label-position="top" @submit.prevent="save">
      <div class="two">
        <el-form-item label="Company" required :error="tried && !f.company.trim() ? 'Enter a company name' : ''"><el-input v-model="f.company" autofocus /></el-form-item>
        <el-form-item label="Segment"><el-select v-model="f.segmentId"><el-option v-for="s in data.segments" :key="s.id" :value="s.id" :label="s.label || s.name" /></el-select></el-form-item>
      </div>
      <p v-if="dupes.length" class="note">Already here {{ dupes.length === 1 ? 'once' : `${dupes.length} times` }}: <button type="button" class="link" @click="ui.openLead(dupes[0].id); ui.addLead = null">{{ data.ctx.leadName(dupes[0].id) }}</button>. You can still add it, for example in another sector.</p>
      <div class="two">
        <el-form-item label="Sector"><el-select v-model="f.sector" filterable allow-create default-first-option clearable placeholder="Pick or type"><el-option v-for="s in sectors" :key="s" :value="s" /></el-select></el-form-item>
        <el-form-item label="Status"><el-select v-model="f.status"><el-option v-for="s in STATUSES" :key="s.value" :value="s.value" :label="s.short" /></el-select></el-form-item>
        <el-form-item label="Contact name"><el-input v-model="f.contact1" /></el-form-item>
        <el-form-item label="Designation"><el-input v-model="f.designation" /></el-form-item>
        <el-form-item label="LinkedIn URL" :error="badUrl ? 'Enter a full web address' : ''"><el-input v-model="f.linkedin1" placeholder="https://www.linkedin.com/in/…" /></el-form-item>
        <el-form-item label="Owner"><OwnerPicker v-model="f.ownerId" /></el-form-item>
      </div>
      <el-form-item label="Notes"><el-input v-model="f.notes" type="textarea" :rows="3" /></el-form-item>
      <div class="actions"><el-button @click="ui.addLead = null">Cancel</el-button><el-button type="primary" native-type="submit">Add lead</el-button></div>
    </el-form>
  </el-dialog>
</template>
<style scoped>
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; } .note { background: var(--amber-bg); color: var(--amber-ink); padding: 8px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 16px; } .note .link { color: inherit; text-decoration: underline; }
@media (max-width: 560px) { .two { grid-template-columns: 1fr; } }
</style>
