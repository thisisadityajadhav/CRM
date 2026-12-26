import { findDates, today } from './dates.js'

/*
 * Reads free-text notes. Three questions:
 *   1. How connected are we? (Replied > Accepted > Connected > Request pending)
 *   2. When did we last reach out? News dates (funding, appointments…) are ignored.
 *   3. Which countries are they targeting? ("Country: …")
 */

const NEG = String.raw`(?:no|not|never|n['’]?t|didn['’]?t|did not|has not|hasn['’]?t|have not|haven['’]?t|yet to|await(?:ing)?|waiting (?:for|on)|pending|until|once|if|when)`
const negated = (words) => new RegExp(String.raw`\b${NEG}\b(?:\s+\w+){0,3}?\s+(?:${words})\b|\bun(?:${words})\b|\b(?:${words})\s+(?:is\s+)?(?:pending|awaited)\b`, 'gi')

const SIGNALS = [
  {
    value: 'Replied',
    words: 'repl(?:y|ied|ies)|respon(?:se|ded|ds)|revert(?:ed)?|answered|interested',
    test: /\b(replied|responded|reverted|answered (?:us|me|back)|(?:got|received|have|had) (?:a |an |their |his |her |the )?(?:positive |quick |short )?(?:reply|response)|(?:reply|response) received|(?:asked|wants?|requested) (?:for|to|us) (?:a |the )?(?:call|meeting|deck|proposal|details|demo|connect))\b/i
  },
  {
    value: 'Accepted',
    words: 'accept(?:ed|s|ance)?',
    test: /\baccepted\b/i
  },
  {
    value: 'Connected',
    words: 'connect(?:ed)?',
    test: /\b(connected|1st[- ](?:degree|connection)|first[- ]degree|already (?:a )?connection|in (?:my|our) network)\b/i
  },
  {
    value: 'Request pending',
    words: null,
    test: /\b((?:connection|linkedin|linked in|connect|follow)?\s*(?:request|invit(?:e|ation)|req)\s*(?:is |was |has been |still )?(?:sent|pending|made|raised|given)|sent (?:\w+ ){0,4}(?:request|invit(?:e|ation)|req)|request(?:ed)? to connect|connection sent|pending (?:request|acceptance|connection)|(?:not|yet to be) accepted|yet to accept|await(?:ing)? accept\w*)\b/i
  }
]

export function readConnection(notes) {
  if (!notes) return ''
  const text = String(notes)
  for (const s of SIGNALS) {
    const cleaned = s.words ? text.replace(negated(s.words), ' ') : text
    if (s.test.test(cleaned)) return s.value
  }
  return ''
}

const OUTREACH = /\b(sent|send|messag\w*|msg\w*|dm(?:ed|'d)?|in-?mail\w*|contacted|reached out|reach(?:ed)? out|outreach|connected|connection|connect|request(?:ed)?|invit\w+|accepted|follow(?:ed)?[\s-]?up\w*|f\/?u\d?|email(?:ed)?|e-mail(?:ed)?|mail(?:ed)?|call(?:ed)?|spoke|talked|met|meeting|demo|replied|reply|responded|response|reverted|pinged|nudged?|remind(?:ed|er)|pitched|proposal|whats ?app(?:ed)?|voicemail|touch(?:ed)? base)\b/gi
const NEWS = /\b(rais(?:ed|es|ing)|fund(?:ing|ed|s|raise)?|series [a-h]\b|seed|round|valuation|appoint\w*|promot(?:ed|ion)|joined|joins|joining|named|hired|elevated|stepp?(?:ed|ing) down|resign\w*|succeed\w*|takes? over|took over|announce\w*|launch\w*|acqui\w+|merg(?:er|ed)|ipo|listed|news|article|press|publish\w*|report(?:ed|s)?|sourced?|founded|established|incorporated|since|effective|w\.?e\.?f|expan(?:d|ded|ds|ding|sion)|opened|partner(?:ed|ship)|awarded|tenure|started as|starts? as|became|approval|approved|trial|clinical|quarter|fy\d*)\b/gi
const SCHEDULE = /\b(next (?:follow|step|call|touch)|follow[\s-]?up (?:on|due|by|scheduled|date)|scheduled?|remind(?:er)? (?:on|for|me)|call (?:on|back)|meeting on)\b/i

const nearest = (re, clause, from, to) => {
  let best = Infinity
  for (const m of clause.matchAll(re)) {
    const end = m.index + m[0].length
    // Words before a date describe it more often than words after it.
    const gap = end <= from ? from - end : (m.index - to) * 1.35 + 2
    if (gap < best) best = gap
  }
  return best
}

/**
 * Dated outreach found in notes.
 * @returns {{touches: {date:string,text:string}[], scheduled: string|null}}
 */
export function readTouches(notes, { order = 'DMY', now = today() } = {}) {
  const touches = []
  let scheduled = null
  if (!notes) return { touches, scheduled }
  // Clause breaks: new lines, semicolons, pipes, bullets, and full stops followed by a capital letter.
  // A period inside "12.03.2025" or "St. Louis" does not split because of the digit/abbreviation guards.
  for (const raw of String(notes).split(/\r?\n|[;|•●]|(?<=[a-z0-9)]{2})\.\s+(?=[A-Z0-9])/)) {
    const clause = raw.trim()
    if (!clause) continue
    const dates = findDates(clause, { order, now })
    if (!dates.length) continue
    const bare = clause.replace(DATE_ONLY_JUNK, '').length === 0 ||
      dates.reduce((s, d) => s.replace(d.text, ''), clause).replace(/[\s\-–—:,.()[\]/&]+/g, '') === ''
    for (const d of dates) {
      const out = nearest(OUTREACH, clause, d.index, d.index + d.length)
      const news = nearest(NEWS, clause, d.index, d.index + d.length)
      if (!bare && (out === Infinity || news < out)) continue
      if (d.iso > now) {
        if (SCHEDULE.test(clause) && (!scheduled || d.iso < scheduled)) scheduled = d.iso
      } else {
        touches.push({ date: d.iso, text: clause.length > 160 ? clause.slice(0, 157) + '…' : clause })
      }
    }
  }
  touches.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { touches, scheduled }
}
const DATE_ONLY_JUNK = /^[\s\-–—:,.()]+$/

const COUNTRY_ALIASES = {
  us: 'United States', usa: 'United States', 'united states': 'United States', 'united states of america': 'United States',
  america: 'United States', uk: 'United Kingdom', 'united kingdom': 'United Kingdom', 'great britain': 'United Kingdom',
  britain: 'United Kingdom', england: 'United Kingdom', uae: 'United Arab Emirates', dubai: 'United Arab Emirates',
  'united arab emirates': 'United Arab Emirates', ksa: 'Saudi Arabia', 'kingdom of saudi arabia': 'Saudi Arabia',
  korea: 'South Korea', 'republic of korea': 'South Korea', holland: 'Netherlands', 'the netherlands': 'Netherlands',
  bharat: 'India', 'czech republic': 'Czechia', 'viet nam': 'Vietnam'
}
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s-])([a-zà-ÿ])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The)\b/g, (m) => m.toLowerCase())

export function readCountries(notes) {
  if (!notes) return []
  const found = new Set()
  for (const m of String(notes).matchAll(/\b(?:target\s+)?countr(?:y|ies)\s*[:=–-]\s*([^\n\r;|•]+)/gi)) {
    // Collapse "U.S.A." to "USA" first so its dots are not read as the end of the sentence.
    const text = m[1].replace(/\b(?:[A-Za-z]\.){2,}/g, (x) => x.replace(/\./g, '')).split(/\.(?:\s|$)|\s[-–—]\s|\(/)[0]
    for (const part of text.split(/,|\/|&|\+|\band\b/i)) {
      const key = part.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.:]+$/, '')
      if (!key || key.length > 40 || /\d/.test(key) || key.split(' ').length > 5) continue
      found.add(COUNTRY_ALIASES[key] ?? titleCase(key))
    }
  }
  return [...found]
}
