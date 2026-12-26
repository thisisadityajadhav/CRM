import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { applyFilter, clone, describeFilter, emptyFilter, facetCounts, normalizeFilter } from '../lib/filter.js'
import { saveBlob } from '../lib/files.js'
import { renderReport } from '../report/client.js'
import { SECTION_LABEL, TEMPLATES } from '../report/templates.js'
import { useData } from './data.js'
import { useExplore } from './explore.js'
import { useSession } from './session.js'

/** The report being worked on. Previewing is open to everyone; saving and downloading need Edit mode. */
export const useReport = defineStore('report', () => {
  const data = useData(), x = useExplore(), session = useSession()
  const t = ref(clone(TEMPLATES[0]))
  const base = ref(JSON.stringify(t.value))
  const bytes = shallowRef(null)
  const busy = ref(false), error = ref('')

  const filter = computed(() => (t.value.useCurrent ? x.filter : t.value.filter))
  const path = computed(() => (t.value.useCurrent ? x.path : t.value.path))
  const counts = computed(() => (t.value.useCurrent ? x.counts : facetCounts(data.leads, t.value.filter, t.value.path, data.now)))
  function setFilter(f) { if (t.value.useCurrent) x.filter = f; else t.value = { ...t.value, filter: f } }
  function setPath(p) { if (t.value.useCurrent) x.path = p; else t.value = { ...t.value, path: p } }
  const leads = computed(() => applyFilter(data.leads, filter.value, path.value, data.now))
  const applied = computed(() => describeFilter(filter.value, path.value, data.ctx))
  const changed = computed(() => JSON.stringify(t.value) !== base.value)
  const saved = computed(() => data.templates.find((s) => s.id === t.value.id))

  function open(template) {
    const c = clone(template)
    delete c.createdAt; delete c.updatedAt
    t.value = { ...clone(TEMPLATES.at(-1)), ...c, filter: normalizeFilter(c.filter ?? emptyFilter()), path: c.path ?? [], sections: (c.sections ?? []).filter((k) => SECTION_LABEL[k]) }
    base.value = JSON.stringify(t.value)
  }
  /** Leaving the shared filters starts the report's own filters from the same point. */
  function setUseCurrent(on) {
    t.value = on ? { ...t.value, useCurrent: true } : { ...t.value, useCurrent: false, filter: clone(x.filter), path: clone(x.path) }
  }

  const input = () => {
    const ids = new Set(leads.value.map((l) => l.id)), whole = leads.value.length === data.leads.length
    return {
      template: clone(t.value), leads: leads.value, now: data.now, generatedAt: Date.now(),
      people: data.people, segments: data.segments,
      // A filtered report only counts tasks that belong to the leads in it.
      tasks: data.tasks.filter((k) => (k.leadId ? ids.has(k.leadId) : whole)),
      settings: { workspace: data.settings.workspace, logo: data.settings.logo },
      applied: applied.value, titlePath: path.value.map((p) => p.label).join(' > ')
    }
  }
  let saving = null // a download in progress; previews wait for it instead of cancelling it
  async function render() {
    if (saving) await saving.catch(() => {})
    busy.value = true; error.value = ''
    try { bytes.value = await renderReport(input()); busy.value = false } catch (e) {
      if (e.name === 'AbortError') return // a newer render is already running
      busy.value = false; error.value = e.message
    }
  }
  async function download() {
    session.assertEdit()
    busy.value = true
    saving = renderReport(input())
    let file
    try { file = await saving } finally { saving = null; busy.value = false }
    session.assertEdit()
    bytes.value = file
    saveBlob(new Blob([file.slice()], { type: 'application/pdf' }), `${t.value.title || 'Report'} ${data.now}.pdf`)
  }
  function save(name) {
    const { id, about, icon, ...rest } = clone(t.value)
    void about; void icon
    // A saved report always keeps the leads it was made for.
    Object.assign(rest, { useCurrent: false, filter: clone(filter.value), path: clone(path.value) })
    const builtIn = TEMPLATES.some((b) => b.id === id)
    const next = data.put('templates', { ...rest, ...(builtIn || name ? {} : { id }), name: name || t.value.name }, `Saved report “${name || t.value.name}”`)
    t.value = { ...t.value, ...rest, id: next, name: name || t.value.name }
    base.value = JSON.stringify(t.value)
  }
  return { t, bytes, busy, error, filter, path, counts, setFilter, setPath, leads, applied, changed, saved, open, setUseCurrent, render, download, save }
})
