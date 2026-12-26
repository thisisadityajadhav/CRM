import { describe, expect, it } from 'vitest'
import { readConnection, readCountries, readTouches } from '../src/lib/notes.js'
import { findDates, parseDate } from '../src/lib/dates.js'
import { enrich, roleGroup, safeUrl } from '../src/lib/derive.js'

const now = '2026-06-20'
const last = (n) => readTouches(n, { now }).touches.at(-1)?.date ?? null

describe('dates', () => {
  it.each([
    ['12/03/2026', '2026-03-12'], ['3-4-26', '2026-04-03'], ['2026-04-01', '2026-04-01'], ['12th March 2026', '2026-03-12'],
    ['March 12, 2026', '2026-03-12'], ['12 Mar', '2026-03-12'], ['Mar 12', '2026-03-12'], ['25/12', '2025-12-25'], ['03/25/2026', '2026-03-25'],
    ["5 Dec'25", '2025-12-05'], ['12.03.2026', '2026-03-12']
  ])('%s', (s, iso) => expect(findDates(s, { now })[0]?.iso).toBe(iso))
  it('honours month-first order', () => expect(findDates('03/04/2026', { order: 'MDY', now })[0].iso).toBe('2026-03-04'))
  it('rejects impossible dates and money', () => {
    expect(findDates('31/02/2026', { now })).toEqual([])
    expect(findDates('raised $5 million, 24/7 support, 50% up', { now }).filter((d) => d.iso)).toEqual([])
  })
  it('reads Excel serials and dates', () => {
    expect(parseDate(46100)).toBe('2026-03-19')
    expect(parseDate(new Date('2026-01-02T00:00:00Z'))).toBe('2026-01-02')
  })
})

describe('connection', () => {
  it.each([
    ['Connection request sent on 12/03/2026', 'Request pending'], ['Sent LinkedIn request', 'Request pending'], ['Request pending', 'Request pending'],
    ['Request sent, not accepted yet', 'Request pending'], ['Request sent. Accepted 14 Mar. Messaged.', 'Accepted'], ['Already connected', 'Connected'],
    ['Accepted. No reply yet', 'Accepted'], ["Accepted but hasn't replied", 'Accepted'], ['Accepted, awaiting reply', 'Accepted'], ['Replied, wants a call', 'Replied'],
    ['Not connected', ''], ['Raised $5M in March', ''], ['', ''], ['Accepted; got a positive reply on 3 May', 'Replied'], ['Unaccepted', '']
  ])('%s → %s', (n, c) => expect(readConnection(n)).toBe(c))
})

describe('last activity ignores news', () => {
  it.each([
    ['Request sent on 12/03/2026. Raised $5M Series A on 2 May 2026.', '2026-03-12'], ['Raised $12M on 2 May 2026', null],
    ['Appointed CEO effective 1 June 2026. Messaged 3 June 2026', '2026-06-03'], ['Joined as CMO on 4 Jan 2026; request sent 6 Jan 2026; accepted 9 Jan 2026', '2026-01-09'],
    ['12/03/2026 - sent request\n15/03/2026 - accepted\n20/03/2026 - follow up sent', '2026-03-20'], ['14/05/2026', '2026-05-14'],
    ['Funding announced 10 May 2026, contacted on 12 May 2026', '2026-05-12'], ['Follow up on 20 Dec 2026', null], ['News: launched new brand 3 Mar 2026', null]
  ])('%s', (n, d) => expect(last(n)).toBe(d))
  it('keeps a planned date as scheduled', () => expect(readTouches('Next follow up on 28 June 2026', { now }).scheduled).toBe('2026-06-28'))
})

describe('countries', () => {
  it.each([
    ['Country: USA. Request sent', ['United States']], ['Country: U.S.A.', ['United States']], ['Country - UAE, Saudi Arabia', ['United Arab Emirates', 'Saudi Arabia']],
    ['country: germany\nSent', ['Germany']], ['Countries: UK & France', ['United Kingdom', 'France']], ['Nothing', []]
  ])('%s', (n, c) => expect(readCountries(n)).toEqual(c))
})

describe('derived fields', () => {
  const li = 'https://linkedin.com/in/x'
  const d = (o) => enrich({ id: '1', company: 'A', status: 'Not contacted', linkedin1: li, ...o }, { now })
  it('schedules follow-ups only when accepted or connected', () => {
    expect(d({ status: 'Contacted', notes: 'Accepted 10 June 2026' }).nextFollowUp).toBe('2026-06-12')
    expect(d({ status: 'First Followup ( 2 days)', notes: 'Accepted. Messaged 10 June 2026' }).nextFollowUp).toBe('2026-06-17')
    expect(d({ status: 'Second Followup ( 7 days)', notes: 'Accepted. Messaged 10 June 2026' }).nextFollowUp).toBe('2026-06-24')
    expect(d({ status: 'Contacted', notes: 'Request sent 10 June 2026' }).nextFollowUp).toBeNull()
    expect(d({ status: 'Contacted', notes: 'Accepted. Replied 10 June 2026' }).nextFollowUp).toBeNull()
  })
  it.each([
    [{ status: 'Contacted', notes: 'Accepted 10 June 2026' }, 'Follow up now'], [{ status: 'Contacted', notes: 'Accepted 19 June 2026' }, 'Scheduled'],
    [{ status: 'Contacted', notes: 'Replied on 10 June 2026' }, 'Reply to them'], [{ status: 'Contacted', notes: 'Request sent 10 June 2026' }, 'Await acceptance'],
    [{}, 'Send request'], [{ linkedin1: '' }, 'Find LinkedIn'], [{ notes: 'Request sent 1 June 2026' }, 'Update status'],
    [{ status: 'Contacted' }, 'Check connection'], [{ status: 'Dead' }, 'Closed'], [{ status: 'Converted', notes: 'Replied' }, 'Closed']
  ])('next action %#', (o, a) => expect(d(o).nextAction).toBe(a))
  it('classifies roles', () => {
    expect(roleGroup({ designation: 'Co-Founder & CEO' })).toBe('Founder / CEO')
    expect(roleGroup({ designation: 'VP Marketing' })).toBe('Marketing')
    expect(roleGroup({ designation: 'x', mappedRole: 'Marketing' })).toBe('Marketing')
    expect(roleGroup({ designation: 'Vice President of Sales' })).toBe('Sales / Growth')
    expect(roleGroup({})).toBe('No role recorded')
  })
  it('never returns an unsafe link', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('www.linkedin.com/in/a')).toBe('https://www.linkedin.com/in/a')
  })
})
