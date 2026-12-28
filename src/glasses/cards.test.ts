import { describe, expect, it } from 'vitest'
import type { PendingRequest } from '../t3/activity'
import type { Insights } from '../t3/insights'
import type { PinnedThread } from '../t3/types'
import { ALL, CARD_ROWS, cardIds, cardLines, NEEDS, type CardInput } from './cards'
import { columns } from './layout'
import type { PageMachine } from './pages'

const NOW = Date.parse('2026-10-27T10:00:00Z')
const thread = (over: Partial<PinnedThread>): PinnedThread => ({
  machineId: 'mac', machineLabel: 'MacBook Pro', id: 'x', title: 'Thread', project: '', status: 'completed',
  needsInput: false, updatedAt: '2026-10-27T09:00:00Z', runStartedAt: null, ...over,
})
const insights: Insights = {
  limits: null, host: { cpu: 0.31, usedMemoryBytes: 58e9, totalMemoryBytes: 100e9 },
  usage: { today: { costUsd: 18, tokens: 1, cachedShare: 0 }, week: { costUsd: 1, tokens: 1, cachedShare: 0 }, models: [] },
  scheduled: [{ id: 't1', title: 'Nightly tests', enabled: true, nextRunAt: '2026-10-27T14:00:00Z', lastRunAt: null, lastRunStatus: null }],
}
const nothing: Insights = { limits: null, host: null, usage: null, scheduled: null }
const machine = (id: string, label: string, over: Partial<PageMachine> = {}): PageMachine => ({ id, label, online: true, insights, ...over })
const approval: PendingRequest = { kind: 'approval', requestId: 'r', itemId: 'i', what: 'Run a command?', detail: 'pnpm migrate', options: [] }

const three = [machine('mac', 'MacBook Pro'), machine('desk', 'desk'), machine('studio', 'Studio', { online: false, insights: nothing })]
const threads = [
  thread({ id: 'a', title: 'Migrate billing', needsInput: true, machineId: 'desk', machineLabel: 'desk' }),
  thread({ id: 'b', title: 'Fix flaky test', status: 'running', runStartedAt: '2026-10-27T09:57:00Z', machineId: 'desk', machineLabel: 'desk' }),
  thread({ id: 'c', title: 'Pick a library', status: 'waiting', needsInput: true }),
]
const input = (over: Partial<CardInput> = {}): CardInput => ({ threads, machines: three, now: NOW, step: () => '$ pnpm test', request: t => (t.id === 'a' ? approval : null), ...over })
const read = (id: string, over: Partial<CardInput> = {}, cursor: number | null = null) =>
  cardLines(id, input(over), cursor, () => 'Tailscale').map(l => [l.left.trim(), l.right].filter(Boolean).join(' | '))

describe('the stack', () => {
  it('starts with what needs you, only while something does', () => {
    expect(cardIds(input())).toEqual([NEEDS, ALL, 'mac', 'desk', 'studio'])
    expect(cardIds(input({ threads: [] }))).toEqual([ALL, 'mac', 'desk', 'studio'])
  })
  it('has no overview card for a single machine, and one to say every machine is off', () => {
    expect(cardIds(input({ machines: [three[0]], threads: [] }))).toEqual(['mac'])
    expect(cardIds(input({ machines: [], threads: [] }))).toEqual([ALL])
    expect(read(ALL, { machines: [], threads: [] })[1]).toBe('Every machine is turned off.')
  })
})

describe('cards', () => {
  it('names what each thread is waiting on, and where', () => {
    expect(read(NEEDS)).toEqual(['Needs you', '★ Migrate billing | desk', 'Run a command? pnpm migrate', '★ Pick a library | MacBook Pro', 'Open it to answer'])
  })
  it('highlights the one being chosen and scrolls to it', () => {
    const many = Array.from({ length: 5 }, (_, i) => thread({ id: `${i}`, title: `T${i}`, needsInput: true }))
    const lines = cardLines(NEEDS, input({ threads: many }), 4, () => '')
    expect(lines[0].right).toBe('5 of 5')
    expect(lines.filter(l => l.tone === 'bright').map(l => l.left.trim())).toEqual(['★ T4', 'Open it to answer'])
  })
  it('sums up every machine on one card', () => {
    expect(read(ALL)).toEqual(['All machines', '● MacBook Pro | ★ 1 CPU 31%', '● desk | ★ 1 ▶ 1', '○ Studio | offline', '', '', 'Next run: Nightly tests | in 4h 0m'])
    expect(read(ALL, { machines: Array.from({ length: 9 }, (_, i) => machine(`${i}`, `M${i}`)) })).toContain('5 more: swipe')
  })
  it('says a thread that waits on its own work is working, not that it needs you', () => {
    const waiting = [thread({ id: 'c', title: 'Run the suite', status: 'waiting', runStartedAt: '2026-10-27T09:57:00Z' })]
    expect(cardIds(input({ threads: waiting }))).not.toContain(NEEDS)
    expect(read('mac', { threads: waiting })[1]).toBe('▶ Run the suite · $ pnpm test | working 3m')
  })
  it('never cuts a count or a load off', () => {
    const busy = (id: string) => Array.from({ length: 12 }, (_, i) => thread({ id: `${id}${i}`, machineId: 'desk', needsInput: i < 2, status: 'running' }))
    for (const threads of [[], busy('a').slice(0, 1), busy('a').slice(2), busy('a')]) {
      const { right } = columns(cardLines(ALL, input({ threads }), null, () => ''))
      expect(right).not.toContain('…')
    }
  })
  it('shows one machine: its threads, load, spend and next run', () => {
    expect(read('desk')).toEqual(['desk · Tailscale | $18.00 today', '★ Migrate billing | needs you', '▶ Fix flaky test · $ pnpm test | working 3m', '', '', 'CPU 31% · RAM 58%', 'Next run: Nightly tests | in 4h 0m'])
    expect(read('desk', { threads: [] })[1]).toBe('Nothing is working right now.')
    expect(read('studio')[0]).toBe('Studio | offline')
  })
  it('leaves the spend of a single machine to the heading', () => {
    expect(read('mac', { machines: [three[0]] })[0]).toBe('MacBook Pro · Tailscale')
  })
  it('puts a request of several lines on one', () => {
    const request = (): PendingRequest => ({ ...approval, detail: 'pnpm migrate\n  --env staging' }) as PendingRequest
    expect(read(NEEDS, { request })[2]).toBe('Run a command? pnpm migrate --env staging')
  })
  it("shows each machine its own account's limit", () => {
    const codex = (id: string, usedPercent: number): Insights => ({ ...insights, limits: [{
      key: `${id}/provider/codex`, driver: 'codex', provider: 'Codex', name: 'Codex', email: `${id}@x.com`, plan: null, source: null, machineId: id,
      workspaceId: null, windows: [{ id: 'w', kind: 'weekly', label: 'Weekly', usedPercent }], credits: 0, reset: null, unavailable: null,
    }] })
    const machines = [machine('mac', 'MacBook Pro', { insights: codex('mac', 100) }), machine('desk', 'desk', { insights: codex('desk', 35) })]
    expect(read('mac', { machines })).toContain('Codex 0% left')
    expect(read('desk', { machines })).toContain('Codex 65% left')
    expect(read(ALL, { machines })).toContain('Codex 1/2 free · 33% left')
  })
  it('counts what does not fit, and always fits the card', () => {
    const busy = Array.from({ length: 9 }, (_, i) => thread({ id: `${i}`, title: 'A very long thread title that goes on '.repeat(3), status: 'running' }))
    expect(read('mac', { threads: busy })).toContain('6 more')
    for (const id of [NEEDS, ALL, 'mac', 'desk', 'studio']) {
      const lines = cardLines(id, input({ threads: [...busy, ...threads] }), 0, () => 'T3 Connect')
      expect(lines.length).toBeLessThanOrEqual(CARD_ROWS)
    }
  })
})
