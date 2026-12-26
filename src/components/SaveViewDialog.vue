<script setup>
import { ref } from 'vue'
import { useUi } from '../stores/ui.js'
import { useData } from '../stores/data.js'
import { useExplore } from '../stores/explore.js'
const ui = useUi(), data = useData(), x = useExplore()
const id = ui.saveView.id, name = ref(ui.saveView.name), pinned = ref(true)
function save() {
  const n = name.value.trim()
  if (!n) return
  if (id) data.put('views', { id, name: n }, `Renamed view to “${n}”`)
  else x.activeView = data.put('views', { name: n, pinned: pinned.value, ...x.viewState() }, `Saved view “${n}”`)
  ui.saveView = null
}
</script>
<template>
  <el-dialog model-value :title="id ? 'Rename view' : 'Save view'" width="420" append-to-body @close="ui.saveView = null">
    <form class="stack" @submit.prevent="save">
      <el-input v-model="name" autofocus placeholder="For example: Overdue in Fintech" aria-label="View name" maxlength="60" />
      <template v-if="!id"><p class="muted small">{{ x.applied.length ? x.applied.join(' · ') : 'No filters: this view shows every lead.' }}</p><el-checkbox v-model="pinned">Pin to the sidebar</el-checkbox></template>
      <div class="actions"><el-button @click="ui.saveView = null">Cancel</el-button><el-button type="primary" native-type="submit" :disabled="!name.trim()">Save</el-button></div>
    </form>
  </el-dialog>
</template>
