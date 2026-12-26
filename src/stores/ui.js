import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as db from '../lib/db.js'

/** What is open, plus display preferences. None of this changes lead data, so it works in Read only. */
export const useUi = defineStore('ui', () => {
  const prefs = ref({ theme: 'system', sidebar: true, filters: false, columns: null, pageSize: 50, density: 'comfortable', meId: '' })
  const systemDark = ref(false)
  const leadId = ref(''), leadList = ref([])
  const records = ref(null)
  const palette = ref(false), nav = ref(false)
  const addLead = ref(null), task = ref(null), assign = ref(null), exporter = ref(null), saveView = ref(null)
  const menu = ref(null) // chart context menu
  const pendingFile = ref(null)

  const dark = computed(() => (prefs.value.theme === 'system' ? systemDark.value : prefs.value.theme === 'dark'))

  async function init() {
    const saved = await db.getPrefs()
    prefs.value = { ...prefs.value, ...saved }
    const mq = matchMedia('(prefers-color-scheme: dark)')
    systemDark.value = mq.matches
    mq.addEventListener('change', (e) => { systemDark.value = e.matches })
  }
  let t
  function setPref(key, value) {
    prefs.value = { ...prefs.value, [key]: value }
    clearTimeout(t)
    t = setTimeout(() => db.setPrefs(JSON.parse(JSON.stringify(prefs.value))).catch(() => {}), 200)
  }
  function openLead(id, list) { leadId.value = id; if (list) leadList.value = list }
  /** Anything that edits must close when Edit mode ends. */
  function closeEditors() { addLead.value = task.value = assign.value = exporter.value = saveView.value = null }

  return { prefs, dark, leadId, leadList, records, palette, nav, addLead, task, assign, exporter, saveView, menu, pendingFile, init, setPref, openLead, closeEditors }
})
