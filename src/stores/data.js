import { defineStore } from 'pinia'
import { computed, ref, shallowRef, triggerRef } from 'vue'
import * as db from '../lib/db.js'
import { makeBackup, openBackup } from '../lib/backup.js'
import { CLOSED_STATUSES, DEFAULT_SEGMENTS, FIELD_LABELS, OUTREACH_STATUSES, PERSON_COLORS, STATUS_BY_VALUE, uid } from '../lib/constants.js'
import { fmtDate, isISO, today } from '../lib/dates.js'
import { companyKey, enrich } from '../lib/derive.js'
import { resolvePlan } from '../lib/importer.js'
import { useSession } from './session.js'
import { useToasts } from './toasts.js'

const SETTINGS = { id: 'settings', workspace: 'Northlead', logo: '', dateOrder: 'DMY', stampActivity: false }
const LOGGED = new Set(['leads', 'people', 'tasks'])
const HIDDEN_FIELDS = new Set(['id', 'src', 'pos', 'createdAt', 'updatedAt', 'origin', 'doneAt', 'row'])
const UNDO_LIMIT = 100

export const useData = defineStore('data', () => {
  const session = useSession()
  const toasts = useToasts()

  const store = Object.fromEntries(db.COLLECTIONS.map((c) => [c, shallowRef(new Map())]))
  const now = ref(today())
  const saving = ref(0)
  const loaded = ref(false)

  const settings = computed(() => ({ ...SETTINGS, ...store.settings.value.get('settings') }))
  const segments = computed(() => [...store.segments.value.values()].sort((a, b) => a.order - b.order))
  const people = computed(() => [...store.people.value.values()].sort((a, b) => a.name.localeCompare(b.name)))
  const activePeople = computed(() => people.value.filter((p) => p.active))
  const tasks = computed(() => [...store.tasks.value.values()].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.createdAt - b.createdAt))
  const views = computed(() => [...store.views.value.values()].sort((a, b) => a.name.localeCompare(b.name)))
  const templates = computed(() => [...store.templates.value.values()].sort((a, b) => a.name.localeCompare(b.name)))
  const sourceFile = computed(() => store.files.value.get('source') ?? null)
  const log = computed(() => [...store.log.value.values()].sort((a, b) => b.ts - a.ts || b.seq - a.seq))

  // Leads are immutable records, so an unchanged lead keeps its derived version across edits.
  let cache = new WeakMap(), cacheKey = ''
  const leads = computed(() => {
    const opts = { now: now.value, dateOrder: settings.value.dateOrder }
    const k = `${opts.now}|${opts.dateOrder}`
    if (k !== cacheKey) { cache = new WeakMap(); cacheKey = k }
    const order = new Map(segments.value.map((s) => [s.id, s.order]))
    const out = []
    for (const raw of store.leads.value.values()) {
      let e = cache.get(raw)
      if (!e) cache.set(raw, (e = enrich(raw, opts)))
      out.push(e)
    }
    return out.sort((a, b) => (order.get(a.segmentId) ?? 99) - (order.get(b.segmentId) ?? 99) || (a.pos ?? 1e9) - (b.pos ?? 1e9) || a.createdAt - b.createdAt)
  })
  const leadById = computed(() => new Map(leads.value.map((l) => [l.id, l])))
  const ctx = computed(() => {
    const companies = new Map()
    for (const l of leads.value) if (l.companyKey && !companies.has(l.companyKey)) companies.set(l.companyKey, l.company)
    return {
      people: store.people.value, segments: store.segments.value, companies,
      leadName: (id) => { const l = leadById.value.get(id); return l ? [l.company, l.contact1].filter(Boolean).join(' · ') || 'Unnamed lead' : 'Deleted lead' }
    }
  })
  const segmentName = (id) => { const s = store.segments.value.get(id); return s?.label || s?.name || 'Unknown segment' }

  /* ---------- persistence ---------- */

  let queue = Promise.resolve()
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('northlead')
  function persist(ops) {
    saving.value++
    queue = queue.then(() => db.write(ops, session.key)).then(() => channel?.postMessage('changed')).catch((e) => {
      toasts.error('Your last change could not be saved', e?.name === 'QuotaExceededError' ? 'This browser is out of storage space. Download a backup, then free some space.' : String(e?.message ?? e))
    }).finally(() => { saving.value-- })
    return queue
  }

  /** Whole-database work waits its turn, so no half-written save can land on either side of it. */
  function exclusive(fn) {
    session.assertEdit()
    const run = queue.then(fn)
    queue = run.catch(() => {})
    return run
  }
  // Other open tabs reload, so none keeps writing with the old key (or with no key at all).
  const setPasscode = async (p) => exclusive(async () => { await session.setPasscode(p, snapshot); channel?.postMessage('reset') })
  const removePasscode = async () => exclusive(async () => { await session.removePasscode(snapshot); channel?.postMessage('reset') })

  async function load() {
    const all = await db.loadAll(session.key)
    for (const c of db.COLLECTIONS) store[c].value = new Map(all[c].map((r) => [r.id, r]))
    if (!store.segments.value.size) store.segments.value = new Map(DEFAULT_SEGMENTS.map((s) => [s.id, s]))
    loaded.value = true
  }
  // Another tab saved something: reload so two windows never overwrite each other with old values.
  let reloadTimer
  channel?.addEventListener('message', ({ data }) => {
    if (!loaded.value) return
    if (data === 'reset') { location.reload(); return }
    clearTimeout(reloadTimer)
    reloadTimer = setTimeout(async () => { await queue; await load(); undoStack.value = []; redoStack.value = [] }, 150)
  })

  /* ---------- one path for every change ---------- */

  const undoStack = shallowRef([]), redoStack = shallowRef([])
  let seq = 0

  /** Readable text for the change log, fixed at the time of the change. */
  function show(field, v, patches = []) {
    if (v == null || v === '') return field === 'ownerId' ? 'Unassigned' : ''
    if (field === 'ownerId') return (store.people.value.get(v) ?? patches.find((p) => p.id === v)?.after)?.name ?? 'Removed person'
    if (field === 'segmentId') return segmentName(v)
    if (field === 'leadId') return ctx.value.leadName(v)
    if (field === 'status') return STATUS_BY_VALUE[v]?.short ?? v
    if (typeof v === 'boolean') return v ? 'Yes' : 'No'
    if (isISO(v)) return fmtDate(v)
    return String(v)
  }
  const nameOf = (c, r) => (c === 'leads' ? [r.company, r.contact1].filter(Boolean).join(' · ') || 'Unnamed lead' : c === 'people' ? r.name : r.title)

  function logEntries(patches, action, batch, quietAdds) {
    const ts = Date.now(), out = []
    const entry = (p, r, extra) => out.push({ id: uid('c'), ts, seq: seq++, batch, action, c: p.c, entityId: p.id, name: nameOf(p.c, r), field: '', old: '', new: '', ...extra })
    for (const p of patches) {
      if (!LOGGED.has(p.c)) continue
      if (!p.before) { if (!quietAdds) entry(p, p.after, { field: 'Record', new: 'Created' }); continue }
      if (!p.after) { entry(p, p.before, { field: 'Record', old: 'Existed', new: 'Deleted' }); continue }
      for (const f of new Set([...Object.keys(p.before), ...Object.keys(p.after)])) {
        if (HIDDEN_FIELDS.has(f) || (p.before[f] ?? '') === (p.after[f] ?? '')) continue
        entry(p, p.after, { field: FIELD_LABELS[f] ?? f, key: f, old: show(f, p.before[f], patches), new: show(f, p.after[f], patches) })
      }
    }
    return out
  }
  function applyPatches(patches) {
    const touched = new Set()
    for (const p of patches) {
      if (p.after) store[p.c].value.set(p.id, p.after)
      else store[p.c].value.delete(p.id)
      touched.add(p.c)
    }
    // Replace the map so that every consumer, including ctx, sees a new reference.
    for (const c of touched) { store[c].value = new Map(store[c].value); triggerRef(store[c]) }
  }
  /**
   * @param patches [{ c, id, before, after }] – before null means create, after null means delete
   */
  function commit(action, patches, { toast = false, quietAdds = false, extraLog = null, track = true } = {}) {
    session.assertEdit()
    patches = patches.filter((p) => p.before !== p.after)
    if (!patches.length) return null
    const batch = uid('b')
    const entries = [...logEntries(patches, action, batch, quietAdds)]
    if (extraLog) entries.push({ id: uid('c'), ts: Date.now(), seq: seq++, batch, action, c: 'system', entityId: '', name: '', field: '', old: '', new: '', ...extraLog })
    const logPatches = entries.map((e) => ({ c: 'log', id: e.id, before: null, after: e }))
    applyPatches([...patches, ...logPatches])
    persist([...patches, ...logPatches].map((p) => (p.after ? { c: p.c, put: p.after } : { c: p.c, del: p.id })))
    if (track) {
      undoStack.value = [...undoStack.value.slice(-UNDO_LIMIT + 1), { action, patches, batch }]
      redoStack.value = []
    }
    if (toast) toasts.success(toast === true ? action : toast, '', { undo: () => undoBatch(batch) })
    return batch
  }
  function replay(from, to, back) {
    session.assertEdit()
    const step = from.value.at(-1)
    if (!step) return
    from.value = from.value.slice(0, -1)
    to.value = [...to.value, step]
    const patches = back ? [...step.patches].reverse().map((p) => ({ ...p, before: p.after, after: p.before })) : step.patches
    commit(`${back ? 'Undo' : 'Redo'}: ${step.action}`, patches, { track: false })
    toasts.info(`${back ? 'Undone' : 'Redone'}: ${step.action}`)
  }
  const undo = () => replay(undoStack, redoStack, true)
  const redo = () => replay(redoStack, undoStack, false)
  /** Undo from a toast steps back through anything done since, so records never end up half reverted. */
  function undoBatch(batch) {
    if (!undoStack.value.some((s) => s.batch === batch)) return
    while (undoStack.value.length) { const last = undoStack.value.at(-1).batch; undo(); if (last === batch) break }
  }

  /* ---------- leads ---------- */

  const patchOf = (c, id, change) => {
    const before = store[c].value.get(id)
    return before ? { c, id, before, after: { ...before, ...change, updatedAt: Date.now() } } : null
  }
  /** What else changes when these fields change. */
  function leadChange(lead, change) {
    const out = { ...change }
    const moved = 'status' in change && change.status !== lead.status
    if (moved && OUTREACH_STATUSES.includes(change.status) && settings.value.stampActivity && !('lastActivitySet' in change)) out.lastActivitySet = now.value
    // A pinned next action or a follow-up that has been acted on no longer applies.
    if ((moved || 'connectionSet' in change || 'nextFollowUpSet' in change) && !('nextActionSet' in change) && lead.nextActionSet) out.nextActionSet = ''
    if (moved && !('nextFollowUpSet' in change) && lead.nextFollowUpSet && (lead.nextFollowUpSet <= now.value || CLOSED_STATUSES.includes(change.status))) out.nextFollowUpSet = ''
    return out
  }
  const count = (n, one = 'lead') => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`

  function updateLeads(ids, change, { action, toast = false } = {}) {
    const patches = []
    for (const id of ids) {
      const l = store.leads.value.get(id)
      if (!l) continue
      const c = leadChange(l, typeof change === 'function' ? change(l) : change)
      if (Object.keys(c).some((k) => (c[k] ?? '') !== (l[k] ?? ''))) patches.push(patchOf('leads', id, c))
    }
    const field = typeof change === 'object' ? FIELD_LABELS[Object.keys(change)[0]] : ''
    return commit(action ?? (patches.length === 1 ? `${field} updated for ${patches[0].after.company || 'lead'}` : `${field} updated for ${count(patches.length)}`), patches, { toast })
  }
  const updateLead = (id, change, opts) => updateLeads([id], change, opts)

  function addLead(values) {
    session.assertEdit()
    const last = Math.max(-1, ...[...store.leads.value.values()].filter((l) => l.segmentId === values.segmentId).map((l) => l.pos ?? -1))
    const lead = { id: uid('l'), segmentId: 'master', status: 'Not contacted', ownerId: '', company: '', sector: '', contact1: '', linkedin1: '', contact2: '', linkedin2: '', designation: '', notes: '', ...values, pos: last + 1, createdAt: Date.now(), updatedAt: null, origin: '' }
    commit(`Added ${lead.company || 'lead'}`, [{ c: 'leads', id: lead.id, before: null, after: lead }], { toast: true })
    return lead.id
  }
  function deleteLeads(ids) {
    const set = new Set(ids)
    const patches = ids.map((id) => ({ c: 'leads', id, before: store.leads.value.get(id), after: null })).filter((p) => p.before)
    for (const t of store.tasks.value.values()) if (set.has(t.leadId)) patches.push({ c: 'tasks', id: t.id, before: t, after: null })
    for (const a of store.activities.value.values()) if (set.has(a.leadId)) patches.push({ c: 'activities', id: a.id, before: a, after: null })
    commit(`Deleted ${count(ids.length)}`, patches, { toast: true })
  }
  /**
   * assignments: Map(leadId -> owner). An owner is a person's id, '' for nobody, or 'new:Name'
   * for somebody typed in on the spot, who joins the team in the same undoable step.
   */
  function assign(assignments, label) {
    session.assertEdit()
    const fresh = new Map()
    const resolve = (v) => {
      if (!v?.startsWith?.('new:')) return v || ''
      const name = v.slice(4).trim(), k = name.toLowerCase()
      const found = people.value.find((p) => p.name.trim().toLowerCase() === k)
      if (!name) return ''
      if (found) return found.id
      if (!fresh.has(k)) fresh.set(k, { ...personDefaults(fresh.size), name, id: uid('p') })
      return fresh.get(k).id
    }
    const patches = []
    for (const [id, who] of assignments) {
      const owner = resolve(who), l = store.leads.value.get(id)
      if (l && (l.ownerId || '') !== owner) patches.push(patchOf('leads', id, { ownerId: owner }))
    }
    const n = patches.length
    const created = [...fresh.values()].map((p) => ({ c: 'people', id: p.id, before: null, after: p }))
    commit(label?.(n) ?? `Assigned ${count(n)}`, [...created, ...patches], { toast: true })
    return n
  }

  /* ---------- activities ---------- */

  const ACTIVITY_EFFECT = { 'Request sent': 'Request pending', Accepted: 'Accepted', Reply: 'Replied' }
  function logActivity(leadId, { type, date, note, personId }) {
    session.assertEdit()
    const lead = leadById.value.get(leadId)
    const a = { id: uid('a'), leadId, type, date, note: note?.trim() ?? '', personId: personId || lead.ownerId || '', createdAt: Date.now() }
    const patches = [{ c: 'activities', id: a.id, before: null, after: a }]
    if (type !== 'Note') {
      const change = {}
      if (!lead.lastActivity || date > lead.lastActivity) change.lastActivitySet = date
      const rank = ['', 'Request pending', 'Connected', 'Accepted', 'Replied']
      const conn = ACTIVITY_EFFECT[type]
      if (conn && rank.indexOf(conn) > rank.indexOf(lead.connection)) change.connectionSet = conn
      if (lead.nextFollowUpSet && lead.nextFollowUpSet <= date) change.nextFollowUpSet = ''
      if (lead.nextActionSet) change.nextActionSet = ''
      if (lead.status === 'Not contacted' && type !== 'Reply') change.status = 'Contacted'
      if (Object.keys(change).length) patches.push(patchOf('leads', leadId, change))
    }
    commit(`${type} logged for ${lead.company || 'lead'}`, patches, { toast: true })
  }
  const deleteActivity = (id) => commit('Activity removed', [{ c: 'activities', id, before: store.activities.value.get(id), after: null }], { toast: true })

  /* ---------- people, tasks, views, templates, segments, settings ---------- */

  const personDefaults = (offset = 0) => ({ email: '', role: '', dailyTarget: null, active: true, color: PERSON_COLORS[(store.people.value.size + offset) % PERSON_COLORS.length], createdAt: Date.now() })
  function savePerson(p) {
    session.assertEdit()
    if (p.id) return commit(`Updated ${p.name}`, [patchOf('people', p.id, p)], { toast: true })
    const person = { ...personDefaults(), ...p, id: uid('p') }
    commit(`Added ${person.name}`, [{ c: 'people', id: person.id, before: null, after: person }], { toast: true })
    return person.id
  }
  function saveTask(t) {
    session.assertEdit()
    if (t.id) return commit(`Updated task “${t.title}”`, [patchOf('tasks', t.id, t)], { toast: true })
    const task = { leadId: '', ownerId: '', due: '', priority: 'Medium', detail: '', done: false, ...t, id: uid('t'), createdAt: Date.now() }
    commit(`Added task “${task.title}”`, [{ c: 'tasks', id: task.id, before: null, after: task }], { toast: true })
    return task.id
  }
  function toggleTask(id) {
    const t = store.tasks.value.get(id)
    commit(`${t.done ? 'Reopened' : 'Completed'} “${t.title}”`, [patchOf('tasks', id, { done: !t.done, doneAt: t.done ? null : Date.now() })], { toast: true })
  }
  const remove = (c, id, action) => commit(action, [{ c, id, before: store[c].value.get(id), after: null }], { toast: true })
  function put(c, record, action, toast = true) {
    session.assertEdit()
    const before = store[c].value.get(record.id) ?? null
    const after = { createdAt: Date.now(), ...before, ...JSON.parse(JSON.stringify(record)), id: record.id ?? uid(c[0]), updatedAt: Date.now() }
    commit(action, [{ c, id: after.id, before, after }], { toast })
    return after.id
  }
  const saveSettings = (change, action = 'Settings saved') => put('settings', { ...change, id: 'settings' }, action)
  const saveSegment = (s, action) => {
    session.assertEdit()
    // The built-in tabs exist in memory until first saved, so write them all once.
    commit(action, segments.value.map((x) => ({ c: 'segments', id: x.id, before: x, after: x.id === s.id ? { ...x, ...s } : { ...x } })), { toast: true })
  }

  /* ---------- import, backup, delete ---------- */

  function applyImport(plan) {
    const { add, update } = resolvePlan(plan)
    const patches = []
    for (const s of plan.segments) if (!store.segments.value.has(s.segment.id)) { const { isNew, ...seg } = s.segment; void isNew; patches.push({ c: 'segments', id: seg.id, before: null, after: seg }) }
    ;(plan.people ?? []).forEach((p, i) => patches.push({ c: 'people', id: p.id, before: null, after: { ...personDefaults(i), id: p.id, name: p.name } }))
    if (plan.file) patches.push({ c: 'files', id: 'source', before: store.files.value.get('source') ?? null, after: { ...plan.file, id: 'source' } })
    for (const l of add) patches.push({ c: 'leads', id: l.id, before: null, after: l })
    for (const u of update) {
      const before = store.leads.value.get(u.id)
      if (before) patches.push({ c: 'leads', id: u.id, before, after: { ...before, ...u.patch, src: u.src, row: u.row, pos: u.pos, updatedAt: Object.keys(u.patch).length ? Date.now() : before.updatedAt } })
    }
    const noise = patches.every((p) => p.c === 'files') && !add.length
    const summary = `${add.length} new, ${update.filter((u) => Object.keys(u.patch).length).length} updated`
    if (noise) { toasts.info('Nothing to import', 'This file matches what is already here.'); return }
    commit(`Imported ${plan.fileName}`, patches, { toast: `Import complete: ${summary}`, quietAdds: true, extraLog: { name: plan.fileName, field: 'Import', new: summary } })
  }
  const snapshot = () => Object.fromEntries(db.COLLECTIONS.map((c) => [c, [...store[c].value.values()]]))
  async function backup() {
    session.assertEdit()
    await queue
    return makeBackup(snapshot(), session.key, session.lock)
  }
  /** Replaces all data on this device. Returns false when the backup's passcode is wrong. */
  async function restore(head, passcode) {
    session.assertEdit()
    const data = await openBackup(head, passcode)
    if (!data) return false
    await exclusive(() => db.replaceAll(data, session.key, session.lock))
    await load()
    undoStack.value = []; redoStack.value = []
    channel?.postMessage('changed')
    return true
  }
  async function deleteEverything() {
    await exclusive(() => db.wipe())
    channel?.postMessage('reset')
    location.hash = '#/'
    location.reload()
  }

  return {
    store, now, saving, loaded, settings, segments, people, activePeople, tasks, views, templates, sourceFile, log, leads, leadById, ctx,
    segmentName, load, undoStack, redoStack, undo, redo, updateLead, updateLeads, addLead, deleteLeads, assign,
    logActivity, deleteActivity, savePerson, saveTask, toggleTask, remove, put, saveSettings, saveSegment,
    applyImport, snapshot, setPasscode, removePasscode, backup, restore, deleteEverything, companyKey
  }
})
