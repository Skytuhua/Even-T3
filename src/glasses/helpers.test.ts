import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { glasses } from '../../test/glasses'
import { speaker } from '../audio/speaker'

/** Subagents: the ones a thread starts to help it. They show only while they need you. */

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }) })
afterEach(() => { speaker.stop(); vi.clearAllTimers(); vi.useRealTimers() })

type Thread = { shell: Record<string, unknown>; requests?: object[]; messages: object[]; steps: string[] }
type Inside = { threads: Map<string, Thread>; publish(): void; emit(id: string): void }

/** Only the working thread d1 is left, with a subagent that wants to run a command. */
async function withHelper() {
  const g = await glasses()
  const demo = g.demo() as unknown as Inside
  for (const id of ['d2', 'd7']) demo.threads.delete(id)
  demo.publish()
  await g.demo().poll()
  await g.wait(1000)
  const parent = demo.threads.get('d1')!
  demo.threads.set('helper', {
    messages: [], steps: [], requests: [{ kind: 'approval', requestId: 'r-h', itemId: 'i', what: 'Run a command?', detail: 'npm run e2e', options: [{ decision: 'accept', label: 'Allow' }, { decision: 'decline', label: 'Deny' }] }],
    shell: { ...parent.shell, id: 'helper', title: 'Run the tests', pinnedAt: null, status: 'waiting', activityRunStatus: 'waiting', pendingRuntimeRequest: { kind: 'command' }, lineage: { relationshipToParent: 'subagent', parentThreadId: 'd1' } },
  })
  demo.publish()
  await g.demo().poll()
  await g.wait(1000)
  return { g, demo }
}

it('says so when a subagent needs you, and takes your answer', async () => {
  const { g, demo } = await withHelper()
  expect(g.text('head')).toContain('1 needs you')
  expect(g.text('status')).toContain('Subagent: Run the tests needs you')
  await g.wait(10_000)
  const respond = vi.spyOn(g.demo(), 'respond')
  await g.open('Subagent: Run')
  expect(g.screen()).toContain('npm run e2e')
  await g.confirm()
  expect(respond).toHaveBeenCalledExactlyOnceWith('helper', 'r-h', { decision: 'accept' })
  demo.threads.get('helper')!.shell = { ...demo.threads.get('helper')!.shell, pendingRuntimeRequest: null, status: 'running' }
  demo.publish()
  await g.demo().poll()
  await g.wait(4000)
  await g.doubleTap()
  expect(g.screen()).not.toContain('Subagent')
  expect(g.text('head')).toContain('working')
})

it('has nothing to settle, pin or snooze on one', async () => {
  const { g } = await withHelper()
  const settle = vi.spyOn(g.demo(), 'settleThread')
  await g.wait(10_000)
  await g.choose('Subagent: Run')
  await g.pick('Settle')
  expect(settle).not.toHaveBeenCalled()
  expect(g.text('status')).toBe('Answer it, and it leaves the list by itself.')
})
