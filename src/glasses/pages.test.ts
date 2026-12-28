import { describe, expect, it } from 'vitest'
import type { Insights } from '../t3/insights'
import type { LimitAccount, LimitWindow } from '../t3/limits'
import { SAFETY_PX, textWidth } from './font'
import { requestSummary } from '../t3/activity'
import { detailWidth } from './layout'
import { accountKey, approvalDecisions, familyKey, limitsText, meter, money, nextRun, pageWindow, spendKey, taskItems, taskKey, todaySpend, tokens, until, usageItems, type PageMachine } from './pages'

const NOW = Date.parse('2026-10-27T10:00:00Z')
const win = (label: string, used: number, resetsInMins?: number, kind = label.startsWith('Session') ? 'session' : 'weekly'): LimitWindow =>
  ({ id: label, kind, label, usedPercent: used, ...(resetsInMins === undefined ? {} : { resetsAt: new Date(NOW + resetsInMins * 60_000).toISOString() }) })
const acct = (name: string, windows: LimitWindow[], over: Partial<LimitAccount> = {}): LimitAccount => ({
  key: `s/${name}`, driver: 'claudeAgent', provider: 'Claude', name: `${name}@x.com`, email: `${name}@x.com`, plan: null, source: 'Proxy',
  machineId: 'm', workspaceId: null, windows, credits: 0, reset: null, unavailable: null, ...over,
})
const insights = (over: Partial<Insights> = {}): Insights => ({
  limits: [
    acct('alex', [win('Session', 0), win('Weekly', 100, 300)]),
    acct('blake', [win('Session', 65, 120), win('Weekly', 100, 5000)]),
    acct('casey', [win('Session', 100, 59), win('Weekly', 29, 8000)]),
    acct('drew', [win('Session', 20, 200), win('Weekly', 20, 7000)]),
    acct('cx', [win('Weekly', 82, 6000)], { key: 'c/cx', driver: 'codex', provider: 'Codex', name: 'cx@x.com', credits: 2, reset: { instanceId: 'codex' } }),
    acct('cursor', [], { key: 'm/provider/cursor', driver: 'cursor', provider: 'Cursor', name: 'Cursor', email: null, unavailable: 'unsupported' }),
  ],
  usage: { today: { costUsd: 42.18, tokens: 18_400_000, cachedShare: 0.94 }, week: { costUsd: 512.4, tokens: 241e6, cachedShare: 0.96 }, models: [{ model: 'claude-opus-5-5', costUsd: 468, tokens: 2e8 }] },
  host: { cpu: 0.19, usedMemoryBytes: 27e9, totalMemoryBytes: 39e9 },
  scheduled: [{ id: 't1', title: 'Nightly bump', enabled: true, nextRunAt: '2026-10-27T12:20:00Z', lastRunAt: null, lastRunStatus: null }],
  ...over,
})
const machine = (over: Partial<PageMachine> = {}): PageMachine => ({ id: 'm', label: 'MacBook Pro', online: true, insights: insights(), ...over })

describe('formatting', () => {
  it('formats money, tokens and time left', () => {
    expect([money(4.214), money(42.18), money(512.4), money(1840)]).toEqual(['$4.21', '$42.18', '$512', '$1.8k'])
    expect([tokens(950), tokens(18_400), tokens(18_400_000), tokens(241e6), tokens(1.2e9)]).toEqual(['950', '18k', '18.4M', '241M', '1.2B'])
    expect([until('2026-10-27T10:14:00Z', NOW), until('2026-10-27T12:14:00Z', NOW), until('2026-10-31T13:00:00Z', NOW)]).toEqual(['14m', '2h 14m', '4d 3h'])
    expect(until('2026-10-27T09:00:00Z', NOW)).toBe('0m')
  })
  it('draws a meter of fixed width', () => {
    expect(meter(0)).toBe('────────')
    expect(meter(50)).toBe('━━━━────')
    expect(meter(100)).toBe('━━━━━━━━')
    expect(meter(150)).toBe('━━━━━━━━')
  })
})

describe('usage page', () => {
  const items = usageItems([machine()], NOW)
  const of = (key: string, list = items) => list.find(i => i.key === key)!
  it('pools each provider: how many accounts are free, and what is left in each window', () => {
    const claude = of(familyKey('claudeAgent'))
    expect([claude.title, claude.side]).toEqual(['Claude', '1 of 4 free'])
    expect(claude.detail[0]).toMatch(/^Session\s+[━─]{5}\s+\d+% left\s+resets in 59m$/)
    expect(claude.detail[1]).toMatch(/^Weekly\s+[━─]{5}\s+38% left\s+resets in 5h 0m$/)
    // Out of the card, the window that runs out first.
    expect(claude.row).toBe('38% left')
  })
  it('names the account of a provider that has one, and its reset credits', () => {
    const codex = of(familyKey('codex'))
    expect([codex.title, codex.side, codex.detail.at(-1)]).toEqual(['Codex', 'cx@x.com', '2 reset credits'])
    expect(of(familyKey('cursor'))).toMatchObject({ title: 'Cursor', side: '', row: 'no limits', detail: ['It does not report how much you have used.'] })
  })
  it('does not list a provider as having no limits when its accounts do report them', () => {
    const mixed = usageItems([machine({ insights: insights({ limits: [acct('a', [win('Weekly', 10)]), acct('direct', [], { key: 'm/provider/claudeAgent', name: 'Claude', email: null, unavailable: 'unsupported' })] }) })], NOW)
    expect(mixed.map(i => i.row)).not.toContain('no limits')
  })
  it('says the next account to free up when none is free', () => {
    const [claude] = usageItems([machine({ insights: insights({ limits: [acct('a', [win('Weekly', 100, 600)]), acct('b', [win('Weekly', 100, 300)])] }) })], NOW)
    expect(claude.side).toBe('0 of 2 free')
    expect(claude.detail).toContain('Next one free in 5h 0m: b')
  })
  it("lists a provider's accounts with free ones first and when each used up one comes back", () => {
    const accounts = usageItems([machine()], NOW, 'claudeAgent')
    expect(accounts.map(i => i.key)).toEqual(['s/drew', 's/casey', 's/alex', 's/blake'].map(accountKey))
    expect(accounts.map(i => [i.mark, i.title, i.side, i.row])).toEqual([
      [null, 'drew', 'free', '80% left'], ['fail', 'casey', 'used up', 'free in 59m'],
      ['fail', 'alex', 'used up', 'free in 5h 0m'], ['fail', 'blake', 'used up', 'free in 3d 11h'],
    ])
    expect(accounts[0].detail.map(l => l.replace(/\s+/g, ' '))).toEqual(['Session ━━━━─ 80% left resets in 3h 20m', 'Weekly ━━━━─ 80% left resets in 4d 20h'])
    expect(usageItems([machine()], NOW, 'nobody')).toEqual([])
  })
  it('shows spend, and says what is missing instead of failing', () => {
    const spent = of(spendKey('m'))
    expect([spent.title, spent.side, spent.row]).toEqual(['Spent', '$42.18 today', '$42.18 today'])
    expect(spent.detail.map(l => l.replace(/\s+/g, ' '))).toEqual(['Today $42.18 18.4M tokens 94% cached', '7 days $512 241M tokens 96% cached', 'Most opus-5-5 $468'])
    const missing = usageItems([machine({ insights: insights({ usage: { missing: 'needs diagnostics:read' }, limits: null }) })], NOW)
    expect(missing.map(i => [i.title, i.row, ...i.detail])).toEqual([['Limits', 'loading…'], ['Spent', 'not available', 'needs diagnostics:read']])
    const denied = usageItems([machine({ insights: insights({ usage: null, limits: { missing: 'denied' } }) })], NOW)
    expect(denied.map(i => [i.title, i.row, ...i.detail])).toEqual([['Limits', 'not available', 'denied'], ['Spent', 'loading…']])
    expect(usageItems([machine({ insights: insights({ limits: [] }) })], NOW)[0].detail).toEqual(['No provider reports a limit.'])
  })
  it('counts an account once when two machines report it, and tells their spend apart', () => {
    const two = usageItems([machine(), machine({ id: 'n', label: 'imaimain' })], NOW)
    expect(two.map(i => i.key)).toEqual([familyKey('claudeAgent'), familyKey('codex'), familyKey('cursor'), spendKey('m'), spendKey('n')])
    expect(two.map(i => i.title).slice(-2)).toEqual(['Spent on MacBook Pro', 'Spent on imaimain'])
    expect(two[0].side).toBe('1 of 4 free')
  })
  it('keeps every line within the card', () => {
    for (const i of [...items, ...usageItems([machine()], NOW, 'claudeAgent')]) for (const line of i.detail) expect(textWidth(line)).toBeLessThanOrEqual(detailWidth() - SAFETY_PX)
  })
})

describe('what the dashboard sums up', () => {
  it('names the busiest limit per provider and the next scheduled run', () => {
    expect(limitsText([machine()])).toBe('Claude 1/4 free · 38% left · Codex 18% left')
    expect(limitsText([machine({ insights: insights({ limits: null }) })])).toBe('')
    expect(nextRun([machine()])?.title).toBe('Nightly bump')
  })
  it('adds up spend, or says there is none to report', () => {
    expect(todaySpend([machine(), machine({ id: 'n' })])).toBe(84.36)
    expect(todaySpend([machine({ insights: insights({ usage: null }) })])).toBeNull()
  })
})

describe('pageWindow', () => {
  const lines = Array.from({ length: 20 }, (_, i) => ({ text: String(i) }))
  it('clamps scrolling and keeps the cursor in view', () => {
    expect(pageWindow(lines, 50, 8, -1)).toBe(12)
    expect(pageWindow(lines, 0, 8, 10)).toBe(3)
    expect(pageWindow(lines, 10, 8, 2)).toBe(2)
    expect(pageWindow(lines.slice(0, 3), 5, 8, -1)).toBe(0)
  })
})

describe('dashboard actions', () => {
  const approval = { kind: 'approval' as const, requestId: 'r1', itemId: 'i1', what: 'Run a command?', detail: 'pnpm migrate', options: [{ decision: 'accept', label: 'Allow' }, { decision: 'acceptForSession', label: 'Allow for session' }, { decision: 'decline', label: 'Deny' }] }

  it('summarises requests, and handles an unknown one', () => {
    expect(requestSummary(null)).toBe('')
    expect(requestSummary(approval)).toBe('Run a command? pnpm migrate')
  })
  it('finds which option allows and which denies, when the decision id is an exact known word', () => {
    expect(approvalDecisions(approval)).toEqual({ allow: 'accept', deny: 'decline' })
    expect(approvalDecisions({ ...approval, options: [{ decision: 'approve', label: 'Yes' }, { decision: 'reject', label: 'No' }] })).toEqual({ allow: 'approve', deny: 'reject' })
    expect(approvalDecisions({ ...approval, options: [{ decision: 'cancel', label: 'Cancel' }, { decision: 'proceed', label: 'Go' }] })).toEqual({ allow: 'proceed', deny: 'cancel' })
  })
  it('does not treat a session-wide or lookalike id as a one-tap allow or deny', () => {
    expect(approvalDecisions({ ...approval, options: [{ decision: 'acceptForSession', label: 'Allow for session' }, { decision: 'decline', label: 'Deny' }] })).toEqual({ allow: null, deny: 'decline' })
    expect(approvalDecisions({ ...approval, options: [{ decision: 'accepted', label: 'Go' }, { decision: 'not_a_decline', label: 'Stop' }] })).toEqual({ allow: null, deny: null })
  })
})

describe('scheduled tasks page', () => {
  const tasks = [
    { id: 'a', title: 'Nightly bump', enabled: true, nextRunAt: '2026-10-27T12:20:00Z', lastRunAt: null, lastRunStatus: 'succeeded' },
    { id: 'b', title: 'Cost report', enabled: true, nextRunAt: '2026-10-30T10:00:00Z', lastRunAt: '2026-10-27T07:00:00Z', lastRunStatus: 'failed' },
    { id: 'c', title: 'Paused thing', enabled: false, nextRunAt: null, lastRunAt: null, lastRunStatus: null },
  ]
  const items = taskItems([machine({ insights: insights({ scheduled: tasks }) })], NOW)
  it('lists each task with when it runs, marking failed and paused ones', () => {
    expect(items.map(i => [i.key, i.mark, i.title, i.row])).toEqual([
      [taskKey('m', 'a'), null, 'Nightly bump', 'in 2h 20m'], [taskKey('m', 'b'), 'fail', 'Cost report', 'in 3d 0h'], [taskKey('m', 'c'), 'stop', 'Paused thing', 'paused'],
    ])
    expect(items.map(i => i.detail)).toEqual([['Runs in 2h 20m', 'Has not run yet'], ['Runs in 3d 0h', 'Last run 3h ago: failed'], ['Paused', 'Has not run yet']])
  })
  it('names the machine only when there are several', () => {
    expect(items[0].side).toBe('')
    const two = taskItems([machine({ insights: insights({ scheduled: tasks }) }), machine({ id: 'n', label: 'studio', insights: insights({ scheduled: [] }) })], NOW)
    // One without tasks takes no room.
    expect(two.map(i => i.side)).toEqual(['MacBook Pro', 'MacBook Pro', 'MacBook Pro'])
  })
  it('explains an empty or unreadable list', () => {
    expect(taskItems([machine({ insights: insights({ scheduled: [] }) })], NOW)[0].detail[0]).toMatch(/None yet/)
    expect(taskItems([machine({ insights: insights({ scheduled: null }) })], NOW)[0].detail).toEqual(['Loading…'])
    expect(taskItems([machine({ insights: insights({ scheduled: { missing: 'denied' } }) })], NOW)[0]).toMatchObject({ title: 'Scheduled tasks', detail: ['denied'], row: 'not available' })
  })
})
