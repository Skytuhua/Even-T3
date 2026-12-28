import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NO_REPLY, NOW, shellThread, t3Server } from '../../test/t3Server'
import { Fleet } from '../fleet'
import type { ThreadLive } from './activity'
import { readScheduled } from './insights'
import { Machine } from './machine'
import { openStream } from './stream'

/** A phone that sleeps, changes networks and loses its connection without being told. */

const SHELL = 'orchestration.subscribeShell'
const THREAD = 'orchestration.subscribeThread'
const running: Machine[] = []
function setup() {
  const server = t3Server()
  const onAuthLost = vi.fn()
  const machine = new Machine(server.net, { id: 'box', label: 'Box', session: server.session }, () => {}, onAuthLost)
  running.push(machine)
  return { server, machine, onAuthLost }
}
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
const say = (id: string, text: string) => ({ id, role: 'assistant', text, streaming: false, createdAt: NOW })
const body = (messages: unknown[], seq = 5) => ({ snapshotSequence: seq, projection: { messages, visibleTurnItems: [] } })
beforeEach(() => { vi.useFakeTimers({ now: new Date(NOW) }) })
afterEach(() => { for (const m of running.splice(0)) m.stop(); vi.useRealTimers() })

it('a snapshot sent on resume is used', async () => {
  const { server, machine } = setup()
  server.bodies.a = body([say('m1', 'one')])
  let live: ThreadLive | undefined
  machine.openThread('a', l => { live = l })
  await settle()
  server.push(THREAD, { kind: 'event', sequence: 6, event: { type: 'message.updated', payload: say('m2', 'two') } })
  server.dropSockets() // the phone slept
  await settle(1000)
  expect(server.calls.filter(c => c.tag === THREAD).at(-1)!.payload.afterSequence).toBe(6)
  // More than 128 events were missed: T3 answers with one snapshot instead of a replay.
  server.bodies.a = body([say('m1', 'one'), say('m2', 'two'), say('m3', 'three')], 400)
  server.push(THREAD, { kind: 'snapshot', ...(server.bodies.a as object) })
  await settle(600_000)
  expect(live!.messages.map(m => m.id)).toEqual(['m1', 'm2', 'm3'])
})

it('a request fails when the ticket never comes, and the next one works', async () => {
  const { server, machine } = setup()
  const real = server.fetch.getMockImplementation()!
  let hang = true
  server.fetch.mockImplementation((u: string, i?: RequestInit) => hang && u.includes('websocket-ticket') ? new Promise<Response>(() => {}) : real(u, i))
  let first = 'pending', second = 'pending'
  machine.sendText({ id: 'a', status: 'completed' }, 'hi').then(() => { first = 'sent' }, e => { first = e.message })
  await settle(600_000)
  hang = false // the connection is fine again
  machine.sendText({ id: 'a', status: 'completed' }, 'again').then(() => { second = 'sent' }, e => { second = e.message })
  await settle(600_000)
  expect({ first, second }).toEqual({ first: expect.not.stringMatching('pending'), second: 'sent' })
})

it('the live list comes back after one ticket request that never answers', async () => {
  const { server, machine } = setup()
  const real = server.fetch.getMockImplementation()!
  let hang = true
  server.fetch.mockImplementation((u: string, i?: RequestInit) => hang && u.includes('websocket-ticket') ? new Promise<Response>(() => {}) : real(u, i))
  machine.start()
  await settle(5_000)
  hang = false
  await settle(3_600_000)
  expect(server.socketFor(SHELL)).toBeDefined()
})

it('a request socket that went dead is replaced', async () => {
  const { server, machine } = setup()
  machine.warm()
  await settle()
  const dead = [...server.sockets][0]
  dead.send = () => {} // network changed: nothing arrives, no close either
  const results: string[] = []
  for (let i = 0; i < 5; i++) {
    machine.sendText({ id: 'a', status: 'completed' }, 'hi').then(() => results.push('sent'), e => results.push(e.message))
    await settle(300_000)
  }
  expect(results).toContain('sent')
})

it('a live feed that went silent is noticed', async () => {
  const { server, machine } = setup()
  machine.start()
  await settle()
  server.push(SHELL, { kind: 'snapshot', snapshot: { snapshotSequence: 2, threads: [shellThread('a', { status: 'running' })], projects: [] } })
  server.state.offline = true // the computer went to sleep; no close frame reaches the phone
  await settle(6 * 3_600_000)
  expect({ link: machine.link, error: machine.error }).not.toEqual({ link: 'live', error: null })
})

it('an old list from HTTP does not replace a newer pushed one', async () => {
  const { server, machine } = setup()
  const real = server.fetch.getMockImplementation()!
  let answer!: () => void
  server.fetch.mockImplementation(async (u: string, i?: RequestInit) => {
    const r = await real(u, i)
    if (u.includes('/orchestration/shell')) await new Promise<void>(res => { answer = res })
    return r
  })
  machine.start()
  await settle()
  server.push(SHELL, { kind: 'snapshot', snapshot: { snapshotSequence: 2, threads: [shellThread('a', { status: 'running' })], projects: [] } })
  server.push(SHELL, { kind: 'thread.updated', sequence: 3, location: 'active', thread: shellThread('a', { status: 'waiting', pendingRuntimeRequest: { id: 'r' } }) })
  answer()
  await settle(600_000)
  expect(machine.shell.sequence).toBe(3)
  expect(machine.thread('a')!.status).toBe('waiting')
})

it('an old thread from HTTP does not undo a pushed reply', async () => {
  const { server, machine } = setup()
  server.bodies.a = body([say('m1', 'one')])
  let live: ThreadLive | undefined
  machine.openThread('a', l => { live = l })
  await settle()
  const real = server.fetch.getMockImplementation()!
  let answer!: () => void
  server.fetch.mockImplementation(async (u: string, i?: RequestInit) => {
    const r = await real(u, i)
    if (u.includes('/bounded')) await new Promise<void>(res => { answer = res })
    return r
  })
  await settle(32_000) // the look at a quiet thread is on its way
  server.push(THREAD, { kind: 'event', sequence: 6, event: { type: 'message.updated', payload: say('m2', 'two') } })
  expect(live!.messages.map(m => m.id)).toEqual(['m1', 'm2'])
  answer()
  await settle(600_000)
  expect(live!.messages.map(m => m.id)).toEqual(['m1', 'm2'])
})

it('a subscription T3 turns down backs off', async () => {
  const server = t3Server()
  const Base = server.net.WebSocket as unknown as new (u: string) => { send(raw: string): void; receive(f: unknown): void }
  let opened = 0
  class Refusing extends Base {
    constructor(u: string) { super(u); opened++ }
    send(raw: string) {
      const f = JSON.parse(raw)
      queueMicrotask(() => this.receive({ _tag: 'Exit', requestId: f.id, exit: { _tag: 'Failure', cause: [{ _tag: 'Fail', error: { _tag: 'X', message: 'Thread not found' } }] } }))
    }
  }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const h = openStream({ net: { ...server.net, WebSocket: Refusing } as never, session: server.session, tag: THREAD, payload: () => ({}), onItem: () => {} })
  await settle(600_000)
  h.close()
  expect(opened).toBeLessThan(100)
})

it('one 403 does not forget the computer', async () => {
  const server = t3Server()
  server.codes.add('code')
  const data = new Map<string, string>()
  const fleet = new Fleet(server.net, { get: async k => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async k => void data.delete(k) }, 'test')
  await fleet.init()
  await fleet.pair(server.session.origin, 'code')
  const real = server.fetch.getMockImplementation()!
  server.dropSockets()
  let n = 0
  server.fetch.mockImplementation((u: string, i?: RequestInit) => n++ === 0 ? Promise.resolve(new Response('Forbidden', { status: 403 })) : real(u, i))
  await settle(30_000)
  expect(fleet.state.machines).toHaveLength(1)
})

it('a message that reached T3 before the connection dropped is not called unsent', async () => {
  const s = t3Server()
  const m = new Machine(s.net, { id: 'box', label: 'Box', session: s.session }, () => {}, () => {})
  s.handlers['orchestration.dispatchCommand'] = () => { queueMicrotask(() => s.dropSockets()); return NO_REPLY }
  let error = ''
  m.sendText({ id: 'a', status: 'completed' }, 'deploy').catch(e => { error = e.message })
  await vi.advanceTimersByTimeAsync(100)
  expect(s.commands()).toHaveLength(1)
  expect(error).not.toContain('Try again')
})

it('reads scheduled tasks the way T3 offers them', async () => {
  const s = t3Server()
  // T3 has no scheduledTasks.list: it answers "Unknown request tag" (seen on a real 0.1.18).
  s.handlers['scheduledTasks.list'] = () => { throw new Error('Unknown request tag: scheduledTasks.list') }
  let result: unknown
  readScheduled(s.net, s.session).then(r => { result = r.map(t => t.id) }, e => { result = String(e) })
  await vi.advanceTimersByTimeAsync(100)
  // The real first item, as T3 sends it.
  if (s.socketFor('scheduledTasks.subscribe')) s.push('scheduledTasks.subscribe', { tasks: [{ id: 't', title: 'Nightly', enabled: true, nextRunAt: NOW }], timeZone: 'UTC' })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(result).toEqual(['t'])
})
it('a live connection that never opens is tried again', async () => {
  const s = t3Server()
  const Base = s.net.WebSocket as unknown as new (u: string) => { onopen?: () => void }
  let made = 0
  class Stuck extends Base { constructor(u: string) { super(u); if (made++ === 0) Object.defineProperty(this, 'onopen', { get: () => undefined, set: () => {} }) } }
  const h = openStream({ net: { ...s.net, WebSocket: Stuck } as never, session: s.session, tag: 'orchestration.subscribeShell', payload: () => ({}), onItem: () => {} })
  await vi.advanceTimersByTimeAsync(3_600_000)
  h.close()
  expect(made).toBeGreaterThan(1)
})
