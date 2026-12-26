import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_MS, useSession } from '../src/stores/session.js'
import { useData } from '../src/stores/data.js'
import { useExplore } from '../src/stores/explore.js'
import * as db from '../src/lib/db.js'
import { readBackupHead } from '../src/lib/backup.js'

// Each test builds its own stores; without this they would act like open tabs of one another.
vi.stubGlobal('BroadcastChannel', undefined)

let session, data
const settle = async () => { while (data.saving) await new Promise((r) => setTimeout(r, 5)) }
const fresh = async () => { setActivePinia(createPinia()); session = useSession(); data = useData(); return session.init() }
beforeEach(async () => { vi.useRealTimers(); await db.wipe(); await fresh(); await data.load() })

afterEach(async () => { vi.useRealTimers(); await settle() })

describe('Read only is enforced in the store', () => {
  it('blocks every mutating or exporting action', async () => {
    await session.requestEdit()
    const id = data.addLead({ company: 'Acme' }), pid = data.savePerson({ name: 'Ann' }), tid = data.saveTask({ title: 'Call' })
    await settle()
    session.exitEdit()
    const before = JSON.stringify(data.snapshot())
    const sync = {
      addLead: () => data.addLead({ company: 'X' }), updateLead: () => data.updateLead(id, { status: 'Dead' }), deleteLeads: () => data.deleteLeads([id]),
      assign: () => data.assign(new Map([[id, pid]])), savePerson: () => data.savePerson({ name: 'B' }), saveTask: () => data.saveTask({ title: 'B' }), toggleTask: () => data.toggleTask(tid),
      logActivity: () => data.logActivity(id, { type: 'Message', date: '2026-01-01' }), put: () => data.put('views', { name: 'v' }, 'x'), saveSettings: () => data.saveSettings({ workspace: 'x' }),
      saveSegment: () => data.saveSegment({ id: 'master', label: 'x' }, 'x'), remove: () => data.remove('tasks', tid, 'x'), undo: () => data.undo(),
      applyImport: () => data.applyImport({ add: [{ id: 'z' }], update: [], conflicts: [], segments: [], fileName: 'f' })
    }
    for (const [n, fn] of Object.entries(sync)) expect(fn, n).toThrow('Switch to Edit mode')
    await expect(data.backup()).rejects.toThrow('Switch to Edit mode')
    await expect(data.restore({}, '')).rejects.toThrow('Switch to Edit mode')
    await expect(data.deleteEverything()).rejects.toThrow('Switch to Edit mode')
    await expect(data.setPasscode('x')).rejects.toThrow('Switch to Edit mode')
    await expect(data.removePasscode()).rejects.toThrow('Switch to Edit mode')
    expect(JSON.stringify(data.snapshot())).toBe(before)
  })
  it('returns to Read only after 10 idle minutes', async () => {
    vi.useFakeTimers()
    await session.requestEdit()
    vi.advanceTimersByTime(IDLE_MS - 1000); session.activity()
    vi.advanceTimersByTime(IDLE_MS - 1000); expect(session.mode).toBe('edit')
    vi.advanceTimersByTime(10_000); expect(session.mode).toBe('read')
  })
})

describe('changes', () => {
  beforeEach(() => session.requestEdit())
  it('logs field, old and new, and undoes and redoes', async () => {
    const id = data.addLead({ company: 'Acme' })
    data.updateLead(id, { status: 'Contacted' })
    const e = data.log.find((x) => x.field === 'Status')
    expect([e.old, e.new]).toEqual(['Not contacted', 'Contacted'])
    expect(data.leadById.get(id).lastActivity).toBeNull() // no date is invented unless the setting is on
    data.undo(); data.saveSettings({ stampActivity: true }); data.updateLead(id, { status: 'Contacted' })
    expect(data.leadById.get(id).lastActivity).toBe(data.now)
    data.undo(); expect(data.leadById.get(id).status).toBe('Not contacted')
    data.redo(); expect(data.leadById.get(id).status).toBe('Contacted')
    data.undo(); data.undo(); data.undo(); expect(data.leads).toHaveLength(0)
    data.redo(); await settle(); await fresh(); await data.load(); expect(data.leads).toHaveLength(1)
  })
  it('starts with no leads, people or tasks', () => expect([data.leads.length, data.people.length, data.tasks.length]).toEqual([0, 0, 0]))
  it('assigns to a typed name and undoes both together', () => {
    const a = data.addLead({ company: 'A' }), b = data.addLead({ company: 'B' })
    data.assign(new Map([[a, 'new:Priya'], [b, 'new:priya ']]))
    expect(data.people.map((p) => p.name)).toEqual(['Priya'])
    expect(data.leads.every((l) => l.ownerId === data.people[0].id)).toBe(true)
    expect(data.log.find((x) => x.field === 'Owner')).toMatchObject({ old: 'Unassigned', new: 'Priya' })
    data.undo(); expect(data.people).toHaveLength(0); expect(data.leads.every((l) => !l.ownerId)).toBe(true)
  })
  it('deletes a lead with its tasks, and restores both', () => {
    const id = data.addLead({ company: 'A' }); data.saveTask({ title: 'T', leadId: id })
    data.deleteLeads([id]); expect([data.leads.length, data.tasks.length]).toEqual([0, 0])
    data.undo(); expect([data.leads.length, data.tasks.length]).toEqual([1, 1])
  })
  it('keeps filters and drill-down in step', () => {
    for (let i = 0; i < 6; i++) data.addLead({ company: 'C' + i, sector: i % 2 ? 'A' : 'B', status: i < 2 ? 'Converted' : 'Contacted', notes: 'x' })
    const x = useExplore()
    x.drill({ conds: [{ dim: 'segment', value: 'master' }] }); expect(x.nextDim).toBe('sector')
    x.drill({ conds: [{ dim: 'sector', value: 'A' }] }); expect([x.visible.length, x.nextDim]).toEqual([3, 'status'])
    x.exclude({ conds: [{ dim: 'segment', value: 'master' }, { dim: 'stage', value: 'Converted' }] }); expect(x.visible).toHaveLength(2)
    x.back(); expect(x.path).toHaveLength(1); x.clear(); expect(x.visible).toHaveLength(6)
  })
})

describe('passcode', () => {
  it('encrypts, unlocks, backs up and restores', async () => {
    await session.requestEdit()
    data.addLead({ company: 'Secret Co' }); await settle()
    await data.setPasscode('hunter22')
    data.addLead({ company: 'Second Secret' }); await settle()
    const raw = await new Promise((res) => { db.open().then((d) => { const q = d.transaction('leads').objectStore('leads').getAll(); q.onsuccess = () => res(q.result) }) })
    expect(raw).toHaveLength(2); expect(raw.every((r) => r.e && !r.v)).toBe(true); expect(JSON.stringify(raw)).not.toContain('Secret')
    const file = await data.backup(); expect(file).not.toContain('Secret')
    expect(await fresh()).toBe(false); expect(session.phase).toBe('locked')
    expect(await session.unlock('nope')).toBe(false); expect(await session.unlock('hunter22')).toBe(true)
    await data.load(); expect(data.leads).toHaveLength(2)
    const p = session.requestEdit(); expect(session.mode).toBe('read')
    expect(await session.confirmEdit('bad')).toBe(false); expect(await session.confirmEdit('hunter22')).toBe(true); expect(await p).toBe(true)
    data.deleteLeads(data.leads.map((l) => l.id)); await settle()
    expect(await data.restore(readBackupHead(file), 'bad')).toBe(false)
    expect(await data.restore(readBackupHead(file), 'hunter22')).toBe(true); expect(data.leads).toHaveLength(2)
    await data.removePasscode(); expect(await fresh()).toBe(true); await data.load(); expect(data.leads).toHaveLength(2)
  })
  it('a write that fails half way leaves the old data in place', async () => {
    const db = await import('../src/lib/db.js')
    await db.replaceAll({ leads: [{ id: 'keep', company: 'Kept' }] }, null, null)
    await expect(db.replaceAll({ leads: [{ id: 'a' }, { id: 'bad', fn: () => {} }] }, null, null)).rejects.toThrow()
    expect((await db.loadAll(null)).leads.map((l) => l.id)).toEqual(['keep'])
    await expect(db.write([{ c: 'leads', del: 'keep' }, { c: 'leads', put: { id: 'bad', fn: () => {} } }], null)).rejects.toThrow()
    expect((await db.loadAll(null)).leads.map((l) => l.id)).toEqual(['keep'])
  })
})
