import { describe, expect, it } from 'vitest'
import { askingFirst, pinnedThreads, shownThreads } from './pinned'
import type { ShellSnapshot, ThreadShell } from './types'

const t = (id: string, over: Partial<ThreadShell> = {}): ThreadShell => ({
  id, projectId: 'p1', title: id, status: 'idle', pinnedAt: '2026-01-01T00:00:00Z', pinOrderKey: null,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '', archivedAt: null, deletedAt: null,
  pendingRuntimeRequest: null, lineage: { relationshipToParent: null }, ...over,
})
const snap = (threads: ThreadShell[]): ShellSnapshot => ({ threads, projects: [{ id: 'p1', title: 'App' }] })

describe('pinnedThreads', () => {
  it('keeps only pinned, live, top-level threads', () => {
    const out = pinnedThreads(snap([
      t('a'), t('unpinned', { pinnedAt: null }), t('sub', { lineage: { relationshipToParent: 'subagent' } }),
      t('arch', { archivedAt: 'x' }), t('settled', { settledOverride: 'settled' }), t('active', { settledOverride: 'active' }), t('del', { deletedAt: 'x' }), t('fork', { lineage: { relationshipToParent: 'fork' } }),
    ]))
    expect(out.map(x => x.id)).toEqual(['a', 'active', 'fork'])
  })
  it('orders keyed pins by key, then keyless newest-first', () => {
    const out = pinnedThreads(snap([
      t('old', { createdAt: '2026-01-01T00:00:00Z' }),
      t('new', { createdAt: '2026-03-01T00:00:00Z' }),
      t('k2', { pinOrderKey: 'b' }),
      t('k1', { pinOrderKey: 'a' }),
    ]))
    expect(out.map(x => x.id)).toEqual(['k1', 'k2', 'new', 'old'])
  })
  it('resolves project names and input requests', () => {
    const [one] = pinnedThreads(snap([t('a', { pendingRuntimeRequest: { kind: 'approval' } })]))
    expect(one).toMatchObject({ project: 'App', needsInput: true })
  })
  it('ignores malformed group shapes', () => {
    const out = pinnedThreads(snap([
      t('bad-str', { group: 'g1' as never }),
      t('bad-obj', { group: { id: 'g1' } as never }),
      t('good', { group: { id: 'g1', name: 'Alpha' } }),
    ]))
    expect(out.find(x => x.id === 'bad-str')?.group).toBeUndefined()
    expect(out.find(x => x.id === 'bad-obj')?.group).toBeUndefined()
    expect(out.find(x => x.id === 'good')?.group).toEqual({ id: 'g1', name: 'Alpha' })
  })
})

describe('threads inside other threads', () => {
  const inside = (id: string, parent: string, over: Partial<ThreadShell> = {}) =>
    t(id, { pinnedAt: null, status: 'running', activityRunStatus: 'running', lineage: { relationshipToParent: 'subagent', parentThreadId: parent }, pendingRuntimeRequest: { kind: 'command' }, ...over })
  const shown = (...threads: ThreadShell[]) => {
    const { pinned, others } = shownThreads(threads)
    return [...pinned.map(x => `pinned ${x.id}`), ...others.map(x => x.id)]
  }
  const question = { pendingRuntimeRequest: { kind: 'user_input' } }

  it('lists a subagent only while it wants an approval, beside the thread it works for', () => {
    expect(shown(t('b', { pinOrderKey: 'b' }), t('a', { pinOrderKey: 'a' }), inside('helper', 'a'))).toEqual(['pinned a', 'pinned helper', 'pinned b'])
    expect(shown(t('a', { pinnedAt: null }), inside('helper', 'a'))).toEqual(['a', 'helper'])
    expect(shown(t('a'), inside('helper', 'a', { pendingRuntimeRequest: null }))).toEqual(['pinned a'])
    expect(pinnedThreads(snap([t('a'), inside('helper', 'a', { title: 'Run the\ntests' })]))[1]).toMatchObject({ id: 'helper', title: 'Subagent: Run the tests', needsInput: true, inside: 'a' })
  })
  it('finds the listed thread through a chain of them, and copes with one that is missing or goes round', () => {
    expect(shown(t('a'), inside('one', 'a', { pendingRuntimeRequest: null }), inside('two', 'one'))).toEqual(['pinned a', 'pinned two'])
    expect(shown(inside('lost', 'gone'))).toEqual([])
    expect(shown(inside('x', 'y', { pendingRuntimeRequest: null }), inside('y', 'x'))).toEqual([])
  })
  it('leaves out what is settled, archived, or shown in its thread already', () => {
    expect(shown(t('a', { settledOverride: 'settled' }), inside('helper', 'a'))).toEqual([])
    expect(shown(t('a'), inside('helper', 'a', { archivedAt: 'x' }))).toEqual(['pinned a'])
    expect(shown(t('a'), inside('helper', 'a', { creationSource: 'provider' }))).toEqual(['pinned a'])
  })
  it('leaves a question to the thread while that is at work, unless only you can answer', () => {
    const working = t('a', { status: 'running', activityRunStatus: 'waiting' })
    expect(shown(working, inside('helper', 'a', question))).toEqual(['pinned a'])
    expect(shown(t('a', { activityRunStatus: null }), inside('helper', 'a', question))).toEqual(['pinned a', 'pinned helper'])
    expect(shown(t('a', { status: 'running' }), inside('helper', 'a', question))).toEqual(['pinned a'])
    expect(shown(working, inside('helper', 'a', { pendingRuntimeRequest: { kind: 'user_input', userOnly: true } }))).toEqual(['pinned a', 'pinned helper'])
  })
  it('treats side chats and workflow steps the same, as T3 does', () => {
    const side = { lineage: { relationshipToParent: 'fork', parentThreadId: 'a', sideChat: true } }
    expect(shown(t('a'), inside('side', 'a', { ...side, pendingRuntimeRequest: null }), inside('step', 'a', { lineage: { workflowStep: true }, pendingRuntimeRequest: null }))).toEqual(['pinned a'])
    expect(pinnedThreads(snap([t('a', { status: 'running' }), inside('side', 'a', { ...side, ...question })])).map(x => x.title)).toEqual(['a', 'Side chat: side'])
  })
})

describe('what needs you', () => {
  it('is a request, or work that ends only when you do something, but not a sign-in between T3 and the agent', () => {
    const needs = (over: Partial<ThreadShell>) => pinnedThreads(snap([t('a', over)]))[0].needsInput
    expect(needs({ pendingRuntimeRequest: { kind: 'command' } })).toBe(true)
    expect(needs({ pendingRuntimeRequest: { kind: 'auth_refresh' } })).toBe(false)
    expect(needs({ status: 'waiting', activityRunStatus: 'waiting' })).toBe(false)
    expect(needs({ pendingBackgroundTasks: [{}, { needsUserAction: true }] })).toBe(true)
    expect(needs({ pendingBackgroundTasks: [{}] })).toBe(false)
  })
  it('has a title on one line, whatever T3 has', () => {
    const title = (text: string) => pinnedThreads(snap([t('a', { title: text })]))[0].title
    expect(title('First line\n  second')).toBe('First line second')
    expect(title('  ')).toBe('Untitled')
  })
})

describe('effective status', () => {
  it('shows a thread as running after a steer, even though the old run reads cancelled', () => {
    const [one] = pinnedThreads(snap([t('a', { status: 'cancelled', activityRunStatus: 'running', activityRunStartedAt: '2026-01-01T00:00:00Z' })]))
    expect(one.status).toBe('running')
    expect(one.runStartedAt).toBe('2026-01-01T00:00:00Z')
  })
  it('falls back to the thread status when nothing is live', () => {
    const [one] = pinnedThreads(snap([t('a', { status: 'completed', activityRunStatus: null })]))
    expect(one.status).toBe('completed')
    expect(one.runStartedAt).toBeNull()
  })
})

describe('snoozed', () => {
  it('hides a pinned thread while its snooze is in the future, and shows it once it ends', () => {
    const future = new Date(Date.now() + 3_600_000).toISOString()
    const past = new Date(Date.now() - 60_000).toISOString()
    const out = pinnedThreads(snap([t('snoozed', { snoozedUntil: future }), t('woke', { snoozedUntil: past }), t('plain')]))
    expect(out.map(x => x.id).sort()).toEqual(['plain', 'woke'])
  })
})

describe('askingFirst', () => {
  const th = (id: string, over: { needsInput?: boolean; status?: string } = {}) => ({ id, needsInput: false, status: 'idle', ...over }) as never as { id: string; needsInput: boolean; status: never }
  it('moves threads waiting on you above the rest, keeping order inside each group', () => {
    const out = askingFirst([th('a'), th('b', { needsInput: true }), th('c'), th('d', { status: 'waiting' }), th('e', { needsInput: true })])
    // `waiting` alone means it waits on its own subagents or commands.
    expect(out.map(x => x.id)).toEqual(['b', 'e', 'a', 'c', 'd'])
  })
  it('does not drop or add threads, and leaves a list with nothing asking alone', () => {
    const list = [th('a'), th('b')]
    expect(askingFirst(list).map(x => x.id)).toEqual(['a', 'b'])
    expect(askingFirst([])).toEqual([])
  })
})
