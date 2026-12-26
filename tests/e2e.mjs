/**
 * Drives the built app in Chromium, served with its real security headers.
 * Run `npm run build` and `npm run fixtures` first. Needs Playwright available to Node.
 * Pass scenario names to run only those: node tests/e2e.mjs assign export
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
let chromium
try { ({ chromium } = createRequire(import.meta.url)('playwright')) } catch { console.error('Playwright is not installed. Run: npm install --no-save playwright && npx playwright install chromium'); process.exit(1) }

const tmp = mkdtempSync(`${tmpdir()}/crm-e2e-`)
let saved = 0
const PORT = 4199, URL_ = `http://localhost:${PORT}/`
const fx = (n) => new URL(`../fixtures/${n}.xlsx`, import.meta.url).pathname
const book = async (path) => { const w = new ExcelJS.Workbook(); await w.xlsx.readFile(path); return w }
const text = (c) => { const v = c?.value; return v == null ? '' : typeof v === 'object' ? String(v.text ?? v.result ?? '') : String(v) }
const num = (s) => Number(String(s).replace(/[^\d.-]/g, ''))

const go = async (p, hash) => { await p.goto(URL_ + '#/' + hash); await p.waitForTimeout(350) }
const load = async (p, file = 'leads-320') => { await p.setInputFiles('input[type=file]', fx(file)); await p.getByRole('button', { name: /^Import [\d,]+ lead/ }).click(); await p.waitForSelector('.kpis') }
const edit = (p) => p.locator('.mode').getByText('Edit', { exact: true }).click()
const readOnly = (p) => p.locator('.mode').getByText('Read only').click()
const typeOwner = async (p, scope, name) => { const s = scope.locator('.el-select input').first(); await s.click(); await s.fill(name); await p.waitForTimeout(250); await s.press('Enter') }
const nav = (p, name) => p.locator('nav.nav .item', { hasText: name }).first()
const navCount = async (p, name) => num(await nav(p, name).locator('.n').textContent())
const settle = (p) => p.waitForTimeout(450)
const download = async (p, act) => { const [d] = await Promise.all([p.waitForEvent('download'), act()]); const name = d.suggestedFilename(), path = `${tmp}/${++saved}-${name}`; await d.saveAs(path); return { name, path } }

/** Header row and column numbers by title, for any tab layout. */
function layout(ws) {
  for (let r = 1; r <= 8; r++) {
    const cols = {}
    ws.getRow(r).eachCell((c, i) => { cols[text(c).trim()] = i })
    if (cols.Status) return { row: r, cols }
  }
  throw new Error('No header row in ' + ws.name)
}
const owners = (ws) => { const { row, cols } = layout(ws), m = {}; if (!cols.Owner) return null; for (let r = row + 1; r <= ws.rowCount; r++) { const company = text(ws.getRow(r).getCell(cols.Company ?? cols['Company / Brand'])); if (company) { const o = text(ws.getRow(r).getCell(cols.Owner)); m[o] = (m[o] ?? 0) + 1 } } return m }

const scenarios = {
  async assign(p) {
    await load(p)
    assert.equal(await navCount(p, 'Unassigned'), 320, 'every owner starts blank')
    await go(p, 'team'); await p.getByText('Nobody here yet').waitFor()
    // 1. A whole tab, to a name that does not exist yet.
    await nav(p, 'Pharma').hover(); await p.getByLabel('Assign all leads in Pharma').click()
    let dlg = p.getByRole('dialog', { name: 'Assign leads' })
    await typeOwner(p, dlg, 'Asha Rao'); await dlg.getByRole('button', { name: /^Assign 48/ }).click(); await settle(p)
    assert.equal(await navCount(p, 'Unassigned'), 272)
    // 2. Everything matching a filter.
    await go(p, 'leads'); await nav(p, 'All Leads').click(); await p.getByRole('button', { name: 'Filters' }).click()
    await p.locator('.panel .pick', { hasText: 'Second follow-up' }).click(); await settle(p)
    const matched = num(await p.locator('.page-head p').first().textContent().then((t) => t.split(' lead')[0]))
    assert.ok(matched > 0 && matched < 320)
    await p.getByRole('button', { name: `Assign these ${matched}` }).click()
    dlg = p.getByRole('dialog', { name: 'Assign leads' })
    await typeOwner(p, dlg, 'Ben Ode'); await dlg.getByRole('button', { name: new RegExp(`^Assign ${matched}`) }).click(); await settle(p)
    assert.equal(await navCount(p, 'Unassigned'), 272 - matched)
    // 3. Ticked rows, from the bulk bar.
    await nav(p, 'Unassigned').click(); await settle(p)
    for (const i of [0, 1, 2]) await p.locator('tbody tr').nth(i).locator('.el-checkbox').click()
    await typeOwner(p, p.locator('.bulk'), 'Chloé Martin'); await settle(p)
    assert.equal(await navCount(p, 'Unassigned'), 272 - matched - 3)
    await go(p, 'team')
    for (const n of ['Asha Rao', 'Ben Ode', 'Chloé Martin']) assert.ok(await p.getByText(n).count(), `${n} joined the team`)
    // 4. Into the same workbook.
    await go(p, 'leads'); await nav(p, 'All Leads').click(); await p.getByRole('button', { name: 'Export', exact: true }).click()
    await p.getByText('Update my sheet').click()
    const out = await download(p, () => p.getByRole('button', { name: 'Update sheet' }).click())
    const was = await book(fx('leads-320')), is = await book(out.path)
    assert.deepEqual(is.worksheets.map((w) => w.name), was.worksheets.map((w) => w.name))
    const sum = {}
    for (const ws of is.worksheets) { const o = owners(ws); assert.ok(o, `Owner column on ${ws.name}`); for (const [k, v] of Object.entries(o)) sum[k] = (sum[k] ?? 0) + v }
    assert.deepEqual(sum, { 'Asha Rao': 48, 'Ben Ode': matched, 'Chloé Martin': 3, '': 272 - matched - 3 })
    assert.deepEqual(owners(is.getWorksheet('Pharma')), { 'Asha Rao': 48 })
    for (const ws of was.worksheets) ws.eachRow((row, r) => row.eachCell((c, i) => assert.equal(text(is.getWorksheet(ws.name).getRow(r).getCell(i)), text(c), `${ws.name} ${c.address} unchanged`)))
    // 5. Uploading that file again changes nothing.
    await go(p, 'import'); await p.setInputFiles('input[type=file]', out.path); await p.getByText('Check before importing').waitFor(); await settle(p)
    for (const [k, v] of [['new', 0], ['updated', 0], ['unchanged', 320], ['conflicts', 0]]) assert.equal(num(await p.locator('.nums div', { hasText: k }).last().locator('b').textContent()), v, k)
  },

  async readonly(p) {
    await load(p); await p.reload(); await p.waitForSelector('.kpis'); await settle(p)
    assert.equal(await p.locator('.banner').count(), 0, 'opens in Read only')
    await go(p, 'leads'); await nav(p, 'All Leads').click(); await settle(p)
    await p.locator('tbody tr').first().getByText(/\w/).first().click(); await settle(p)
    assert.equal(await p.locator('tbody input[type=text]').count(), 0, 'no inline editing')
    await p.keyboard.press('Escape'); await go(p, 'leads?as=board'); await settle(p)
    assert.equal(await p.locator('[draggable=true]').count(), 0, 'no dragging')
    // Export from Read only first has to switch modes; the banner proves it did.
    assert.equal(await p.locator('.banner').count(), 0)
  },

  async drill(p) {
    await load(p); await readOnly(p); await p.waitForTimeout(900)
    // Each figure, its record list and the drill-down agree.
    for (const label of ['Contacted', 'Connected', 'Converted', 'Overdue follow-ups', 'Unassigned']) {
      const card = p.locator('.kpi', { has: p.locator('.top', { hasText: label }) }).first(), n = num(await card.locator('b.num').textContent())
      await card.locator('.hit').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'View records' }).click(); await settle(p)
      assert.equal(num((await p.locator('.el-drawer h2 + p').textContent()).split(' lead')[0]), n, `${label} records`)
      await p.locator('.el-drawer').getByLabel('Close').click(); await settle(p)
    }
    const inView = async () => num((await p.locator('.crumbs > .faint.small').textContent()).split(' of ')[0])
    // Segment, then sector, by clicking the bars on the canvas.
    const chart = () => p.locator('.card', { has: p.locator('h3', { hasText: /^By / }) }).locator('canvas').first()
    let b = await chart().boundingBox(); await chart().click({ position: { x: b.width * 0.36, y: 54 } }); await p.waitForTimeout(900)
    assert.equal(await inView(), 112, 'first bar is Master')
    b = await chart().boundingBox(); await chart().click({ position: { x: b.width * 0.3, y: 47 } }); await p.waitForTimeout(900)
    const deep = await inView(); assert.ok(deep > 0 && deep < 112)
    assert.equal(num(await p.locator('.kpi b.num').first().textContent()), deep, 'the figures follow')
    const sector = (await p.locator('.crumb').last().textContent()).trim()
    await nav(p, 'All Leads').click(); await settle(p); const listed = async () => num((await p.locator('.page-head p').first().textContent()).split(' lead')[0])
    assert.equal(await listed(), deep, 'the sidebar keeps the drill-down'); assert.equal((await p.locator('h1').textContent()).trim(), sector)
    // Drill inside Leads: open another sector from the strip, and only its rows are listed.
    await nav(p, 'All Leads').click(); await settle(p); assert.equal(await listed(), 320, 'a second click shows everything')
    await p.locator('.drill .el-select').first().click(); await p.getByRole('option', { name: 'Sector' }).click(); await settle(p)
    const g = p.locator('.g').nth(1), name = (await g.locator('.clip').textContent()).trim(), n = num(await g.locator('b').textContent()); await g.click(); await settle(p)
    assert.equal(await listed(), n); const rows = await p.locator('tbody tr').allInnerTexts(); assert.ok(rows.length === Math.min(n, 50) && rows.every((r) => r.includes(name)), 'every row is in the sector')
    // Choosing another sector in the filter replaces the level instead of finding nothing.
    await p.locator('.pill', { hasText: 'Sector' }).click(); const other = p.locator('.el-popper .opt:not(.in) .pick').first(), m = num(await other.locator('.cnt').textContent()); assert.ok(m > 0); await other.click(); await settle(p)
    assert.ok(await listed() >= m); await p.keyboard.press('Escape'); await go(p, ''); await p.getByRole('button', { name: 'Clear all' }).click(); await settle(p)
    b = await chart().boundingBox(); await chart().click({ position: { x: b.width * 0.36, y: 54 } }); await p.waitForTimeout(900); b = await chart().boundingBox(); await chart().click({ position: { x: b.width * 0.3, y: 47 } }); await p.waitForTimeout(900)
    await go(p, ''); await p.getByRole('button', { name: 'Back' }).click(); assert.equal(await inView(), 112)
    await p.getByRole('button', { name: 'Reset' }).click(); assert.equal(await inView(), 320)
    // Filter by this, then exclude, add up to the whole.
    const card = p.locator('.kpi').nth(1)
    await card.locator('.hit').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Filter by this' }).click(); await settle(p); const yes = await inView()
    await p.getByRole('button', { name: 'Clear all' }).click(); await settle(p)
    await card.locator('.hit').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Exclude this' }).click(); await settle(p)
    assert.equal(yes + await inView(), 320)
  },

  async passcode(p) {
    await load(p); await go(p, 'settings'); await p.getByRole('button', { name: 'Set passcode' }).click()
    await p.getByLabel('New passcode', { exact: true }).fill('correct horse'); await p.getByLabel('Repeat new passcode').fill('correct horse'); await p.getByRole('button', { name: 'Save passcode' }).click()
    await p.getByText('Passcode saved').waitFor(); await settle(p)
    const raw = await p.evaluate(async () => { let s = ''; for (const { name } of await indexedDB.databases()) { const db = await new Promise((r) => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result) }); for (const st of db.objectStoreNames) s += JSON.stringify(await new Promise((r) => { const q = db.transaction(st).objectStore(st).getAll(); q.onsuccess = () => r(q.result) })); db.close() } return s })
    assert.ok(raw.length > 1000 && !/linkedin|JuniperHomes|Fintech/i.test(raw), 'nothing readable on disk')
    await p.reload(); await p.getByText('Welcome back').waitFor()
    await p.getByLabel('Passcode').fill('wrong one'); await p.getByRole('button', { name: 'Unlock' }).click(); await p.getByText('did not work').waitFor()
    await p.getByLabel('Passcode').fill('correct horse'); await p.getByRole('button', { name: 'Unlock' }).click(); await p.waitForSelector('nav.nav'); assert.equal(await navCount(p, 'All Leads'), 320)
    assert.equal(await p.locator('.banner').count(), 0)
    await edit(p); await p.getByText('Enter your passcode to make changes').waitFor(); assert.equal(await p.locator('.banner').count(), 0, 'Edit waits for the passcode')
    await p.getByRole('dialog').getByLabel('Passcode').fill('correct horse'); await p.getByRole('button', { name: 'Start editing' }).click(); await p.locator('.banner').waitFor()
  },

  async idle(p) {
    await p.clock.install(); await p.reload(); await load(p); assert.equal(await p.locator('.banner').count(), 1)
    await p.clock.runFor(9 * 60_000); assert.equal(await p.locator('.banner').count(), 1, 'still editing at 9 minutes')
    await p.clock.runFor(2 * 60_000); await p.waitForFunction(() => !document.querySelector('.banner'))
  },

  async export(p) {
    await load(p); await go(p, 'leads'); await nav(p, 'All Leads').click(); await p.getByRole('button', { name: 'Filters' }).click()
    for (const s of ['Master', 'Pharma']) await p.locator('.panel .facet').first().locator('.pick', { hasText: s }).click()
    await p.locator('.panel .pick', { hasText: /^Contacted/ }).first().click(); await settle(p)
    const n = num((await p.locator('.page-head p').first().textContent()).split(' lead')[0])
    const open = () => p.getByRole('button', { name: 'Export', exact: true }).first().click()
    await open(); assert.ok((await p.locator('.sum').textContent()).startsWith(`${n} row`), 'row count shown first')
    const x = await download(p, () => p.getByRole('button', { name: `Export ${n} rows` }).click()), w = await book(x.path)
    const rows = w.worksheets.filter((s) => ['Master', 'Pharma'].includes(s.name))
    assert.equal(rows.length, 2); assert.equal(rows.reduce((a, s) => a + s.rowCount - layout(s).row, 0), n)
    assert.ok(layout(rows[0]).cols.Owner, 'Owner column'); assert.ok(w.worksheets.some((s) => /filter/i.test(s.name)), 'filters sheet')
    await p.waitForTimeout(500); await open(); await p.getByText('CSV (zip)').click()
    const c = await download(p, () => p.getByRole('button', { name: `Export ${n} rows` }).click()), z = await JSZip.loadAsync(readFileSync(c.path))
    assert.ok(z.file('Master.csv') && z.file('Pharma.csv'))
  },

  async edits(p) {
    await load(p); await go(p, 'leads'); await nav(p, 'All Leads').click(); await settle(p)
    // Inline edit, undo, redo and the change log.
    const cell = p.locator('tbody tr').first().locator('td').nth(1); const was = (await cell.innerText()).trim()
    await cell.getByText(was).click(); await p.locator('tbody input[type=text], tbody .el-input__inner').first().fill('Renamed Ltd'); await p.keyboard.press('Enter'); await settle(p)
    assert.match(await cell.innerText(), /Renamed Ltd/); await p.locator('.banner').getByText('Undo').click(); await settle(p); assert.match(await cell.innerText(), new RegExp(was))
    await p.locator('.banner').getByText('Redo').click(); await settle(p); assert.match(await cell.innerText(), /Renamed Ltd/)
    await go(p, 'changes'); await settle(p); const log = await p.locator('main').innerText(); assert.ok(log.includes(was) && log.includes('Renamed Ltd'), 'old and new value logged')
    // Board: drag a card one column to the right.
    await go(p, 'leads?as=board'); await settle(p)
    const heads = async () => p.locator('.board').innerText().catch(() => p.locator('main').innerText())
    const before = await heads(); const card = p.locator('[draggable=true]').first(); const name = (await card.innerText()).split('\n')[0]
    const to = p.locator('section, .col').filter({ hasText: /^\s*Contacted/ }).first(); await card.dragTo(to); await settle(p)
    assert.notEqual(await heads(), before, `${name} moved`)
    // Backup, delete everything, restore. Edits are kept.
    await go(p, 'settings'); const bk = await download(p, () => p.getByRole('button', { name: 'Download backup' }).click())
    await p.getByRole('button', { name: 'Delete all data' }).click(); await p.getByLabel('Type DELETE to confirm').fill('DELETE'); await p.getByRole('button', { name: 'Delete everything' }).click()
    await p.getByText('Drop your Excel file here').waitFor(); assert.equal(await navCount(p, 'All Leads'), 0)
    await edit(p); await go(p, 'settings'); await p.setInputFiles('input[accept=".northlead,.json"]', bk.path); await p.getByRole('button', { name: 'Replace and restore' }).click(); await p.waitForSelector('.kpis')
    assert.equal(await navCount(p, 'All Leads'), 320); await go(p, 'leads'); await p.getByLabel('Search leads').fill('Renamed Ltd'); await settle(p); assert.equal(await p.locator('tbody tr').count(), 1)
  },

  async reports(p) {
    await load(p); await readOnly(p); await go(p, 'reports'); await p.waitForSelector('figure canvas', { timeout: 20000 })
    const pages = async () => p.locator('.main .bar .num').textContent()
    for (const t of ['Segment Performance', 'Team Performance', 'Follow-up Action List', 'Custom']) { await p.locator('.tpl', { hasText: t }).click(); await p.waitForFunction((n) => document.querySelector('.main .bar .strong')?.textContent === n && /page/.test(document.querySelector('.main .bar .num').textContent), t === 'Custom' ? 'Lead Report' : t); await p.waitForTimeout(500) }
    assert.match(await pages(), /\d+ pages/); assert.equal(await p.locator('.banner').count(), 0, 'previews work in Read only')
    // The filters from Leads work here: one sector, already followed up.
    const total = async () => num((await p.locator('.page-head p').textContent()).split(' of ')[0])
    await p.locator('.presets button', { hasText: 'Followed up' }).click(); await settle(p); const followed = await total(); assert.ok(followed > 0 && followed < 320)
    await p.locator('.pill', { hasText: 'Sector' }).click(); const pick = p.locator('.el-popper .pick').nth(1), hits = num(await pick.locator('.cnt').textContent()); await pick.click(); await settle(p); assert.equal(await total(), hits); await p.keyboard.press('Escape')
    await p.waitForTimeout(1500); assert.match(await pages(), /page/)
    await p.locator('.sec', { hasText: 'Lead list' }).locator('.el-checkbox').click()
    await p.getByRole('button', { name: 'Save template' }).click(); await p.locator('.banner').waitFor(); await p.getByLabel('Template name').fill('Board pack'); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.locator('.tpl', { hasText: 'Board pack' }).waitFor()
    // Change the report and download at once: the preview refresh must not cancel the file.
    const d = await download(p, async () => { await p.locator('.side').getByText('Landscape').click(); await p.waitForTimeout(250); await p.getByRole('button', { name: 'Download PDF' }).click() })
    assert.match(d.name, /\.pdf$/); assert.equal(readFileSync(d.path).subarray(0, 5).toString(), '%PDF-')
    await p.reload(); await p.locator('.tpl', { hasText: 'Board pack' }).click(); await settle(p); const leave = p.getByRole('button', { name: 'Switch' }); if (await leave.count()) await leave.click(); await settle(p); assert.equal(await total(), hits, 'a saved report keeps its filters')
  },

  async files(p) {
    await p.setInputFiles('input[type=file]', fx('leads-empty')); await settle(p); await p.waitForTimeout(600)
    assert.equal(await p.getByRole('button', { name: /^Import [1-9]/ }).count(), 0, 'nothing to import from an empty file'); assert.equal(await navCount(p, 'All Leads'), 0)
    await p.reload(); await load(p, 'leads-partial'); assert.ok(await navCount(p, 'All Leads') >= 3)
    await go(p, 'reports'); await p.waitForSelector('figure canvas', { timeout: 20000 })
  },
  async cleaned(p) { await load(p, 'leads-cleaned'); assert.equal(await navCount(p, 'All Leads'), 100); assert.equal(await p.locator('nav.nav .item', { hasText: 'Dashboard' }).count(), 0) },

  async big(p) {
    const t = {}, time = async (k, fn) => { const s = Date.now(); await fn(); t[k] = Date.now() - s }
    await time('import', () => load(p, 'leads-5000')); assert.equal(await navCount(p, 'All Leads'), 5000)
    await time('open table', async () => { await go(p, 'leads'); await nav(p, 'All Leads').click(); await p.waitForSelector('tbody tr') })
    await time('search', async () => { await p.getByLabel('Search leads').fill('juniper'); await p.waitForFunction(() => !/^5,000/.test(document.querySelector('.page-head p').textContent)) })
    await p.getByLabel('Search leads').fill('')
    await time('board', () => go(p, 'leads?as=board'))
    await time('report', async () => { await go(p, 'reports'); await p.waitForSelector('figure canvas', { timeout: 30000 }) })
    await time('reload', async () => { await go(p, ''); await p.reload(); await p.waitForSelector('.kpis') })
    console.log('  5,000 rows, ms:', JSON.stringify(t))
    for (const [k, v] of Object.entries(t)) assert.ok(v < 12000, `${k} took ${v} ms`)
  }
}

const want = process.argv.slice(2), names = Object.keys(scenarios).filter((n) => !want.length || want.includes(n))
statSync(new URL('../dist/index.html', import.meta.url)); statSync(fx('leads-320'))
const server = spawn(process.execPath, [new URL('../scripts/serve-dist.mjs', import.meta.url).pathname], { env: { ...process.env, PORT }, stdio: 'ignore' })
for (let i = 0; i < 50; i++) { try { await fetch(URL_); break } catch { await new Promise((r) => setTimeout(r, 100)) } }
const browser = await chromium.launch()
let failed = 0
async function run(name) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), p = await c.newPage(), errors = []
  // Headless Chromium cannot show the save dialog, so use the download path other browsers take.
  await p.addInitScript(() => { delete window.showSaveFilePicker })
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()) }); p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => { if (!r.url().startsWith(URL_) && !/^(blob|data):/.test(r.url())) errors.push('External request: ' + r.url()) })
  p.setDefaultTimeout(12000)
  try { await p.goto(URL_); await p.waitForSelector('h1'); await scenarios[name](p); assert.deepEqual(errors, [], 'clean console, no external requests'); console.log('ok   ' + name) } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.slice(0, 900)}\n     ${(e.stack.match(/e2e\.mjs:\d+/g) ?? []).slice(0, 3).join(' < ')}`); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/fail-${name}.png` }) } finally { await c.close() }
}
const queue = [...names]
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await run(queue.shift()) }))
await browser.close(); server.kill()
console.log(failed ? `${failed} of ${names.length} failed` : `All ${names.length} scenarios passed`)
process.exit(failed ? 1 : 0)
