/** Synthetic workbooks for tests and demos. Every name here is invented; no real lead data. */
import ExcelJS from 'exceljs'

function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) }
const DAY = 864e5
export const iso = (d) => new Date(d).toISOString().slice(0, 10)
const dmy = (d) => iso(d).split('-').reverse().join('/')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const words = (d) => { const [y, m, x] = iso(d).split('-'); return `${+x} ${MON[m - 1]} ${y}` }

const A = ['Bright', 'Cedar', 'Nova', 'Quill', 'Harbor', 'Lumen', 'Orchid', 'Pebble', 'Summit', 'Tidal', 'Velvet', 'Willow', 'Ember', 'Fjord', 'Copper', 'Indigo', 'Maple', 'Saffron', 'Atlas', 'Juniper']
const B = ['works', 'Foods', 'Labs', 'Health', 'Retail', 'Motors', 'Energy', 'Bank', 'Studio', 'Logistics', 'Textiles', 'Pay', 'Learning', 'Homes', 'Air', 'Beauty', 'Farms', 'Cloud', 'Media', 'Sports']
const F = ['Asha', 'Rohan', 'Meera', 'Kabir', 'Elena', 'Tomás', 'Ingrid', 'Yusuf', 'Chloé', 'Daniel', 'Priya', 'Marcus', 'Sana', 'Hugo', 'Leila', 'Nikhil']
const L = ['Verma', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Haddad', 'Silva', 'Novak', 'Iyer', 'Brandt', 'Quinn', 'Rossi', 'Banerjee', 'Fischer']
const SECTORS = ['FMCG', 'Fintech', 'Healthcare', 'Automotive', 'Edtech', 'Real Estate', 'E-commerce', 'Beauty & Personal Care', 'Logistics', 'Hospitality', 'SaaS', 'Agritech', 'Textiles', 'Energy']
const ROLES = ['CEO', 'Chief Marketing Officer', 'VP Marketing', 'Founder', 'Head of Brand', 'Marketing Director', 'CFO', 'Head of Growth', 'COO', 'Head of People']
const COUNTRIES = ['USA', 'UK', 'UAE', 'Germany', 'Singapore', 'Australia', 'Canada', 'France', 'Saudi Arabia']
const ST = ['Contacted', 'First Followup ( 2 days)', 'Second Followup ( 7 days)', 'Third Followup ( 14 days)', 'Follow-up', 'In Progress', 'Converted', 'Not Interested', 'Dead']

export const STANDARD = ['S.No', 'Company / Brand', 'Sector', 'First Contact Person (LinkedIn URL)', 'Second Contact Person (LinkedIn URL)', 'First Contact Person Name', 'Second Contact Person Name', 'Designation', 'Notes', 'Status']
export const PHARMA = ['Company', 'Home Market', 'Sector', 'Executive Name', 'Role / Title', 'Mapped Role (CEO/Marketing)', 'LinkedIn / Source URL', 'Status']
export const CLEAN = ['Company', 'Sector', 'Contact 1', 'LinkedIn 1', 'Contact 2', 'LinkedIn 2', 'Designation', 'Status', 'Connection', 'Last Activity', 'Next Follow-up', 'Next Action', 'Notes']
export const TABS = ['Master', 'Pharma', 'Startup Who Got Funding', 'Business Targeting Internationa', 'Leadership Movment Tracker']

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')

export function person(r) { const n = `${F[(r() * F.length) | 0]} ${L[(r() * L.length) | 0]}`; return { n, u: `https://www.linkedin.com/in/${slug(n)}-${(r() * 9000 + 1000) | 0}/` } }

export function rowsFor(tab, count, seed = 7, now = Date.now()) {
  const r = rng(seed + tab.length)
  const pick = (a) => a[(r() * a.length) | 0]
  return Array.from({ length: count }, (_, i) => {
    const p1 = person(r), p2 = person(r)
    const status = r() < 0.42 ? 'Not contacted' : pick(ST.concat(ST.slice(0, 5), ST.slice(0, 3)))
    const first = now - (1 + ((r() * r() * 110) | 0)) * DAY
    const notes = []
    if (tab.startsWith('Startup')) notes.push(`Raised $${(r() * 40 + 2) | 0}M Series A on ${words(now - ((r() * 300) | 0) * DAY)}.`)
    if (tab.startsWith('Leadership')) notes.push(`Appointed as ${pick(ROLES)} effective ${words(now - ((r() * 200) | 0) * DAY)}.`)
    if (tab.startsWith('Business')) notes.push(`Country: ${pick(COUNTRIES)}${r() < 0.2 ? ', ' + pick(COUNTRIES) : ''}.`)
    if (status !== 'Not contacted') {
      const day = r() < 0.5 ? dmy : words
      if (r() < 0.9) notes.push(`Connection request sent on ${day(first)}.`)
      if (r() < 0.6) {
        notes.push(`Accepted on ${day(Math.min(now, first + 2 * DAY))}.`)
        if (status !== 'Contacted') notes.push(`Follow up message sent ${day(Math.min(now, first + 4 * DAY))}.`)
        if (r() < 0.18) notes.push('Replied, asked for deck.')
      }
    }
    return {
      no: i + 1, company: `${pick(A)}${r() < 0.5 ? ' ' : ''}${pick(B)}${count > 300 ? ' ' + ((r() * count) / 2 | 0) : ''}`, sector: pick(SECTORS), p1, p2: r() < 0.55 ? p2 : null,
      hasLi: r() < 0.88, role: pick(ROLES), notes: notes.join(' '), status
    }
  })
}

export function addSheet(wb, tab, rows) {
  const ws = wb.addWorksheet(tab)
  if (tab === 'Pharma') {
    ws.addRow(PHARMA)
    for (const x of rows) {
      ws.addRow([x.company, 'India', 'Pharma', x.p1.n, x.role, /market|brand/i.test(x.role) ? 'Marketing' : 'CEO', x.hasLi ? { text: 'LinkedIn', hyperlink: x.p1.u } : 'https://example.com/leadership', x.status === 'Not contacted' ? null : 'Done'])
    }
  } else {
    ws.addRow([`${tab} – lead tracker`]); ws.addRow([]); ws.addRow(['Updated weekly'])
    ws.addRow(STANDARD)
    for (const x of rows) {
      ws.addRow([x.no, x.company, x.sector, x.hasLi ? { text: x.p1.u, hyperlink: x.p1.u } : null, x.p2 ? { text: 'Profile', hyperlink: x.p2.u } : null, x.p1.n, x.p2?.n, x.role, x.notes, x.status === 'Not contacted' ? null : x.status])
    }
  }
  return ws
}
export async function originalWorkbook(total, seed) {
  const wb = new ExcelJS.Workbook()
  const share = [0.35, 0.15, 0.2, 0.18, 0.12]
  let left = total
  TABS.forEach((t, i) => { const n = i === 4 ? left : Math.round(total * share[i]); left -= n; addSheet(wb, t, rowsFor(t, n, seed)) })
  return wb
}
