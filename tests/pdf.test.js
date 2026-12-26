import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { originalWorkbook } from '../scripts/fixture-data.mjs'
import { readSheets } from '../src/lib/xlsxCore.js'
import { parseWorkbook, planImport } from '../src/lib/importer.js'
import { enrich } from '../src/lib/derive.js'
import { DEFAULT_SEGMENTS } from '../src/lib/constants.js'
import { buildReport, clean } from '../src/report/build.js'
import { makePdf } from '../src/report/pdf.js'
import { SECTIONS, TEMPLATES } from '../src/report/templates.js'
import { today } from '../src/lib/dates.js'

const fonts = Object.fromEntries(['Inter-400.ttf', 'Inter-600.ttf', 'Jakarta-700.ttf'].map((f) => [f, readFileSync(`src/assets/pdf-fonts/${f}`).toString('base64')]))
const people = ['Asha Rao', 'Ben Ode', 'Chloé Martin'].map((name, i) => ({ id: 'p' + i, name, active: true }))
let leads
const now = today()
beforeAll(async () => {
  const plan = planImport(parseWorkbook(await readSheets(await (await originalWorkbook(600, 5)).xlsx.writeBuffer())), [])
  leads = plan.add.map((l, i) => enrich({ ...l, ownerId: i % 5 ? people[i % 3].id : '' }))
  mkdirSync('dist-test', { recursive: true })
})
const tasks = [{ id: 't', title: 'Send the deck', ownerId: 'p0', due: '2020-01-01', priority: 'High', done: false, leadId: '' }]
const input = (template, rows = leads) => ({ template, leads: rows, people, segments: DEFAULT_SEGMENTS, tasks, settings: { workspace: 'Test Workspace', logo: '' }, now, generatedAt: Date.now(), applied: ['Status: Contacted', 'Segment is not Pharma'] })

/** Render, then read the PDF back: no blank pages, nothing outside the page. */
async function check(name, template, rows) {
  const bytes = await makePdf(buildReport(input(template, rows)), fonts)
  writeFileSync(`dist-test/${name}.pdf`, bytes)
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i), [, , w, h] = page.view
    const items = (await page.getTextContent()).items.filter((t) => t.str.trim())
    const links = (await page.getAnnotations()).filter((a) => a.subtype === 'Link')
    for (const t of items) {
      expect(t.transform[4], `${name} p${i} “${t.str}”`).toBeGreaterThanOrEqual(0)
      expect(t.transform[4] + t.width, `${name} p${i} “${t.str}”`).toBeLessThanOrEqual(w + 1)
      expect(t.transform[5], `${name} p${i} “${t.str}”`).toBeGreaterThan(8); expect(t.transform[5]).toBeLessThan(h)
    }
    // Header and footer alone are about six text runs; a real page has more.
    expect(items.length, `${name} p${i} is blank`).toBeGreaterThan(6)
    pages.push({ text: items.map((t) => t.str).join(' '), links })
  }
  return pages
}
describe('PDF reports', () => {
  for (const t of TEMPLATES) it(t.name, async () => {
    const pages = await check(t.id, t)
    if (t.sections[0] === 'cover') expect(pages[1].text).toContain('Applied filters: Status: Contacted')
    expect(pages.at(-1).text).toContain(`Page ${pages.length} of ${pages.length}`)
    if (t.id === 'followups') { expect(pages.length).toBeGreaterThan(1); expect(pages[1].text).toContain('Next action'); expect(pages[0].links.some((l) => l.url?.includes('linkedin.com'))).toBe(true) }
    if (t.sections.includes('toc')) expect(pages[1].links.some((l) => l.dest)).toBe(true)
  })
  it('makes exactly one appendix page per group, both ways round', async () => {
    for (const orientation of ['portrait', 'landscape']) for (const dim of ['segment', 'sector']) {
      const pages = await check(`appendix-${dim}-${orientation}`, { ...TEMPLATES.at(-1), orientation, sections: ['cover'], appendix: dim })
      const n = new Set(leads.map((l) => (dim === 'segment' ? l.segmentId : l.sector))).size
      expect(pages).toHaveLength(n + 1)
    }
  })
  it('keeps one page per group when every name is long', async () => {
    const long = leads.map((l) => enrich({ ...l, company: 'Consolidated ' + l.company + ' (International Holdings Group)', contact1: 'Maximiliana Featherstonehaugh-Venkataraman' }))
    for (const orientation of ['portrait', 'landscape']) expect(await check('long-' + orientation, { ...TEMPLATES.at(-1), orientation, sections: ['cover'], appendix: 'segment' }, long)).toHaveLength(6)
  })
  it('survives every section with no leads, odd text and long words', async () => {
    const all = { ...TEMPLATES.at(-1), sections: SECTIONS.map((s) => s.key), appendix: 'owner' }
    await check('empty', all, [])
    const odd = enrich({ ...leads[0], id: 'odd', company: 'W'.repeat(90) + ' 株式会社 🚀', contact1: 'अशा', sector: 'X'.repeat(80), linkedin1: 'https://linkedin.com/in/x' })
    await check('odd', { ...all, orientation: 'landscape' }, [odd, ...leads.slice(0, 40)])
    expect(clean('🚀 Zoë 株')).toBe('Zoë ?')
  })
})
