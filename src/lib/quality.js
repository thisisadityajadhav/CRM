import { isLinkedIn, safeUrl } from './derive.js'

const dupKey = (l) => `${l.segmentId}|${l.companyKey}|${(l.sector || '').toLowerCase().trim()}|${(l.contact1 || '').toLowerCase().trim()}`

/** Data-quality checks. Each returns the exact leads it is about, so every count can be opened. */
export function qualityChecks(leads) {
  const seen = new Map()
  const variants = new Map()
  const links = new Map()
  for (const l of leads) {
    if (l.companyKey) seen.set(dupKey(l), [...(seen.get(dupKey(l)) ?? []), l])
    const s = (l.sector || '').trim()
    if (s) {
      const k = s.toLowerCase().replace(/[^a-z0-9]+/g, '')
      if (!variants.has(k)) variants.set(k, new Map())
      variants.get(k).set(s, (variants.get(k).get(s) ?? 0) + 1)
    }
    for (const u of new Set([l.linkedin1, l.linkedin2].filter(isLinkedIn).map((x) => safeUrl(x).toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '')))) {
      if (!/linkedin\.com\/in\//.test(u)) continue
      if (!links.has(u)) links.set(u, new Map())
      links.get(u).set(l.id, l)
    }
  }
  const sharedLinks = new Set()
  // The same person against different companies is worth a look; the same company across sectors is expected.
  for (const m of links.values()) if (new Set([...m.values()].map((l) => l.companyKey)).size > 1) for (const id of m.keys()) sharedLinks.add(id)
  const messy = new Set([...variants.values()].filter((m) => m.size > 1).flatMap((m) => [...m.keys()]))
  const check = (key, label, help, severity, test) => {
    const rows = leads.filter(test)
    return { key, label, help, severity, count: rows.length, ids: rows.map((l) => l.id) }
  }
  return [
    check('company', 'Missing company name', 'These rows cannot be matched reliably when you re-import.', 'high', (l) => !l.companyKey),
    check('duplicate', 'Possible duplicates', 'Same segment, company, sector and first contact.', 'high', (l) => l.companyKey && seen.get(dupKey(l)).length > 1),
    check('linkedin', 'No LinkedIn profile', 'Nobody can be reached on LinkedIn until one is added.', 'high', (l) => !l.hasLinkedIn),
    check('contact', 'No contact name', 'Neither contact has a name.', 'medium', (l) => !l.contact1 && !l.contact2),
    check('sector', 'Missing sector', 'Left out of sector charts.', 'medium', (l) => !l.sector?.trim()),
    check('status', 'Status behind the notes', 'Notes show outreach, but the status is still Not contacted.', 'medium', (l) => l.status === 'Not contacted' && (l.connection || l.lastActivity)),
    check('undated', 'Contacted, with no date', 'No outreach date could be read from the notes, so no follow-up can be scheduled.', 'medium', (l) => l.stage >= 2 && !l.lastActivity && !l.signals.includes('Closed')),
    check('variants', 'Inconsistent sector spelling', 'The same sector is written in more than one way.', 'low', (l) => messy.has((l.sector || '').trim())),
    check('badlink', 'Link is not LinkedIn', 'A contact link points somewhere else or is not a valid web address.', 'low', (l) => [l.linkedin1, l.linkedin2].some((u) => u && !isLinkedIn(u))),
    check('shared', 'LinkedIn profile used for several companies', 'The same profile appears against different companies.', 'low', (l) => sharedLinks.has(l.id)),
    check('designation', 'No designation', 'Left out of role groups.', 'low', (l) => !l.designation?.trim() && !l.mappedRole),
    check('owner', 'No owner', 'Nobody is responsible for these yet.', 'low', (l) => !l.ownerId)
  ]
}
/** Share of leads with none of the high or medium issues. */
export function qualityScore(leads, checks) {
  if (!leads.length) return null
  const bad = new Set(checks.filter((c) => c.severity !== 'low').flatMap((c) => c.ids))
  return Math.round(((leads.length - bad.size) / leads.length) * 100)
}
