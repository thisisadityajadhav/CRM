import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { applyFilter, chips, clone, describeFilter, emptyFilter, facetCounts, isFiltered, newRule, normalizeFilter } from '../lib/filter.js'
import { DIMS, DRILL_ORDER, dimText } from '../lib/dims.js'
import { DEFAULT_COLUMNS } from '../lib/columns.js'
import { useData } from './data.js'
import { useUi } from './ui.js'

/** The current filters and drill-down. One instance, so they carry over from screen to screen. */
export const useExplore = defineStore('explore', () => {
  const data = useData()
  const ui = useUi()
  const filter = ref(emptyFilter())
  const path = ref([])          // [{ label, conds: [{ dim, value }] }]
  const drillBy = ref('')       // '' = follow the standard order
  const sort = ref({ key: '', dir: 'asc' })
  const activeView = ref('')
  const selected = ref(new Set())

  const visible = computed(() => applyFilter(data.leads, filter.value, path.value, data.now))
  const counts = computed(() => facetCounts(data.leads, filter.value, path.value, data.now))
  const chipList = computed(() => chips(filter.value, data.ctx))
  const active = computed(() => isFiltered(filter.value, path.value))
  const applied = computed(() => describeFilter(filter.value, path.value, data.ctx))

  const used = computed(() => new Set(path.value.flatMap((c) => c.conds.map((x) => x.dim))))
  const nextDim = computed(() => drillBy.value || DRILL_ORDER.find((d) => !used.value.has(d)) || 'lead')

  // A lead that leaves the current view must not stay selected and be changed unseen.
  watch(visible, (rows) => {
    if (!selected.value.size) return
    const ids = new Set(rows.map((l) => l.id))
    const keep = [...selected.value].filter((id) => ids.has(id))
    if (keep.length !== selected.value.size) selected.value = new Set(keep)
  })

  const labelOf = (conds) => conds.map((c) => dimText(c.dim, c.value, data.ctx)).join(' · ')
  function drill({ conds, label }) {
    if (!conds?.length) return
    if (conds.length === 1 && conds[0].dim === 'lead') { ui.openLead(conds[0].value); return }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    if (path.value.some((c) => same(c.conds, conds))) return
    path.value = [...path.value, { label: label || labelOf(conds), conds: clone(conds) }]
    if (conds.some((c) => c.dim === drillBy.value)) drillBy.value = ''
  }
  const back = () => { path.value = path.value.slice(0, -1) }
  const goto = (n) => { path.value = path.value.slice(0, n) }
  const reset = () => { path.value = []; drillBy.value = '' }

  function filterBy({ conds }) {
    const f = clone(filter.value)
    for (const c of conds) f.facets[c.dim] = { in: [c.value], ex: (f.facets[c.dim]?.ex ?? []).filter((v) => v !== c.value) }
    filter.value = f
  }
  function exclude({ conds }) {
    const f = clone(filter.value)
    if (conds.length === 1) {
      const { dim, value } = conds[0], cur = f.facets[dim] ?? {}
      f.facets[dim] = { in: (cur.in ?? []).filter((v) => v !== value), ex: [...new Set([...(cur.ex ?? []), value])] }
    } else {
      // Not (A and B) is the same as (not A) or (not B).
      f.advanced = f.advanced.op === 'or' && f.advanced.rules.length ? { op: 'and', rules: [{ ...f.advanced, id: 'g' + Date.now() }] } : { ...f.advanced, op: 'and' }
      f.advanced.rules.push({ id: 'x' + Date.now(), op: 'or', rules: conds.map((c) => ({ ...newRule(c.dim), op: 'nin', a: [c.value] })) })
    }
    filter.value = f
  }
  /** Exactly the leads behind a number on screen. */
  function records({ conds, label, ids }) {
    const list = ids ?? visible.value.filter((l) => conds.every((c) => { const v = DIMS[c.dim].get(l); return Array.isArray(v) ? (v.length ? v.includes(c.value) : c.value === '') : v === c.value })).map((l) => l.id)
    ui.records = { title: label || (conds?.length ? labelOf(conds) : 'All leads in view'), ids: list }
  }

  function setFacet(dim, values, side = 'in') {
    const f = clone(filter.value)
    const other = side === 'in' ? 'ex' : 'in'
    f.facets[dim] = { [side]: values, [other]: (f.facets[dim]?.[other] ?? []).filter((v) => !values.includes(v)) }
    filter.value = f
    activeView.value = ''
  }
  function clear() { filter.value = emptyFilter(); path.value = []; drillBy.value = ''; activeView.value = '' }
  /** Sidebar destinations start clean so their counts are what you see. */
  function show(facets = {}) { const f = emptyFilter(); f.facets = facets; filter.value = f; reset(); activeView.value = '' }
  function removeChip(chip) { const f = clone(filter.value); chip.remove(f); filter.value = f }

  const viewState = () => ({ filter: clone(filter.value), path: clone(path.value), drillBy: drillBy.value, sort: { ...sort.value }, columns: [...(ui.prefs.columns ?? DEFAULT_COLUMNS)] })
  function applyView(v) {
    filter.value = normalizeFilter(v.filter)
    path.value = clone(v.path ?? [])
    drillBy.value = v.drillBy ?? ''
    sort.value = { key: '', dir: 'asc', ...v.sort }
    if (v.columns?.length) ui.setPref('columns', v.columns)
    activeView.value = v.id
  }

  return { filter, path, drillBy, sort, activeView, selected, visible, counts, chipList, active, applied, nextDim, drill, back, goto, reset, filterBy, exclude, records, setFacet, clear, show, removeChip, viewState, applyView, labelOf }
})
