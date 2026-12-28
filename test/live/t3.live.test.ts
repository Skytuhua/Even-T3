import { JSDOM } from 'jsdom'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { Fleet } from '../../src/fleet'
import { imagesIn, type ThreadImage } from '../../src/images/find'
import { ThreadImages } from '../../src/images/threadImages'
import type { Net } from '../../src/net'
import { DEFAULT_SETTINGS } from '../../src/settings'
import type { ThreadLive } from '../../src/t3/activity'
import type { Machine } from '../../src/t3/machine'
import { DEFAULT_PERMISSIONS, pairingScopes, type PairPermissions } from '../../src/t3/pairing'
import { startT3 } from './server.mjs'

/**
 * The app's own code against a real T3 server with a stand-in agent: pairing, threads, pictures and
 * approvals. They catch what a pretend server cannot: T3 changing what it sends.
 */

let t3: Awaited<ReturnType<typeof startT3>>
beforeAll(async () => {
  t3 = await startT3()
  // Pictures come through a page's own XMLHttpRequest, so T3's cross-origin rules apply as on the phone.
  globalThis.XMLHttpRequest = page.XMLHttpRequest
})
afterAll(() => t3?.stop())
const paired: Fleet[] = []
afterEach(async () => { for (const fleet of paired.splice(0)) await fleet.remove(fleet.state.machines[0].id) })

const page = new JSDOM('', { url: 'https://glasses.example/' }).window
const net = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket, inEven: false } as unknown as Net

async function pair(permissions: PairPermissions = DEFAULT_PERMISSIONS, codeScopes = pairingScopes(permissions), using: Net = net) {
  const data = new Map<string, string>()
  const fleet = new Fleet(using, { get: async k => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async k => void data.delete(k) }, 'live test')
  await fleet.init()
  await fleet.pair(t3.origin, await t3.code(codeScopes), permissions)
  paired.push(fleet)
  const machine = fleet.machine(fleet.state.machines[0].id)!
  return { fleet, machine }
}

/** Waits until `check` gives something. */
async function until<T>(what: string, check: () => T | undefined | null | false, ms = 10_000): Promise<T> {
  for (const end = Date.now() + ms; ;) {
    const value = check()
    if (value) return value
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}.\n${t3.log().slice(-2000)}`)
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

async function start(machine: Machine, text: string) {
  const config = await machine.config()
  const project = await until('the project', () => machine.projects().find(p => p.title === 'Storefront'))
  return machine.launch({ settings: { ...DEFAULT_SETTINGS, projectId: project.id, runtimeMode: 'approval-required' }, config, title: text, text })
}

/** Opens a thread as the glasses do. */
function open(machine: Machine, id: string) {
  const seen: { live: ThreadLive | null; close(): void } = { live: null, close: () => {} }
  seen.close = machine.openThread(id, live => { seen.live = live }).close
  return seen
}
const replies = (live: ThreadLive | null) => (live?.messages ?? []).filter(m => m.role === 'assistant').map(m => m.text)

async function size(blob: Blob) {
  const bytes = new DataView(await new Promise<ArrayBuffer>(resolve => { const r = new page.FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob) }))
  return [bytes.getUint32(16), bytes.getUint32(20)] // a PNG's header
}

describe('a real T3 server', () => {
  it('stays signed in: renews its pairing, even with a token that has ended', async () => {
    const { fleet, machine } = await pair()
    const { session } = machine
    expect(session.proofKey).toBeDefined()
    const first = session.accessToken
    const socket = fleet.diagnose(machine.id)
    expect((await socket).every(step => step.ok)).toBe(true)
    session.expiresAt = Date.now() - 1000 // as after an hour: the next request has to renew
    expect((await fleet.diagnose(machine.id)).map(step => [step.name, step.ok])).toEqual([['Reach server', true], ['Signed in', true], ['Live connection', true], ['Can send', true]])
    expect(session.accessToken).not.toBe(first)
  })

  it('pairs, starts a thread, shows its reply and takes another message', async () => {
    const { machine } = await pair()
    expect(machine.session.scope.split(' ').sort()).toEqual(pairingScopes(DEFAULT_PERMISSIONS).sort())
    const id = await start(machine, 'hello there')
    const thread = open(machine, id)
    await until('the reply', () => replies(thread.live).some(t => t.includes('Echo:') && t.includes('hello there')))
    const shell = await until('the thread in the list', () => machine.thread(id))
    await until('the first turn to end', () => machine.thread(id)?.status !== 'running')
    await machine.sendText(shell, 'and again')
    await until('the second reply', () => replies(thread.live).some(t => t.includes('and again')))
    thread.close()

    // Opened again it comes as a snapshot, with T3's short ids; what changes after that must not show twice.
    const again = open(machine, id)
    await until('the thread again', () => replies(again.live).length >= 2)
    const messages = again.live!.messages
    expect(messages.every(m => typeof m.id === 'string')).toBe(true)
    await until('the second turn to end', () => machine.thread(id)?.status !== 'running')
    await machine.sendText(machine.thread(id)!, 'third')
    await until('the third reply', () => replies(again.live).some(t => t.includes('third')))
    const ids = again.live!.messages.map(m => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(replies(again.live)).toHaveLength(3)
    again.close()
  })

  it('shows all of a thread that did a lot while the phone was asleep', async () => {
    let asleep = false
    const sockets = new Set<WebSocket>()
    class PhoneSocket extends globalThis.WebSocket { constructor(url: string) { super(url); sockets.add(this) } }
    const phoneNet = { inEven: false, WebSocket: PhoneSocket, fetch: (url: string, init?: RequestInit) => asleep ? Promise.reject(new Error('asleep')) : fetch(url, init) } as unknown as Net
    const { machine: phone } = await pair(DEFAULT_PERMISSIONS, undefined, phoneNet)
    const { machine: desk } = await pair()
    const id = await start(desk, 'first')
    const thread = open(phone, id)
    const idle = () => until('the turn to end', () => desk.thread(id)?.status === 'completed')
    await until('the first reply', () => replies(thread.live).some(t => t.includes('first')))
    await idle()
    asleep = true
    for (const socket of sockets) socket.close()
    // T3 replays up to 128 events that were missed; past that it sends the thread as it is now.
    for (let i = 1; i <= 24; i++) {
      await desk.sendText(desk.thread(id)!, `turn-${i}.`)
      await until(`turn ${i}`, () => desk.thread(id)?.status !== 'completed')
      await idle()
    }
    asleep = false
    await until('the last reply on the phone', () => replies(thread.live).some(t => t.includes('turn-24.')), 30_000)
    thread.close()
  }, 110_000)

  it('reads the scheduled tasks', async () => {
    const { machine } = await pair()
    machine.refreshInsights(true, ['scheduled'])
    await until('the scheduled tasks', () => machine.insights.scheduled !== null)
    expect(machine.insights.scheduled).toEqual([])
  })

  it('finds and loads the pictures a tool returned', async () => {
    const { machine } = await pair()
    const id = await start(machine, 'show pictures')
    const thread = open(machine, id)
    let list: ThreadImage[] = []
    const images = new ThreadImages(id, itemId => machine.toolImages(id, itemId), () => { list = images.list })
    await until('two pictures', () => { if (thread.live) images.update(thread.live); return list.length === 2 })
    expect(await Promise.all(list.map(async i => size(await machine.image(i))))).toEqual([[320, 200], [200, 200]])
    images.close()
    thread.close()
  })

  it('loads a picture file a reply points at, and says so when the pairing does not allow it', async () => {
    const { machine } = await pair()
    const id = await start(machine, 'show a file')
    const thread = open(machine, id)
    const [image] = await until('the picture', () => { const found = imagesIn(thread.live ?? { messages: [] }, id); return found.length ? found : null })
    expect(image.name).toBe('Home page')
    expect(await size(await machine.image(image))).toEqual([1280, 800])
    await expect(machine.image({ ...image, source: { _tag: 'media-file', threadId: id, path: 'shots/gone.png' } })).rejects.toMatchObject({ reason: 'gone' })
    thread.close()

    const without = await pair({ files: false })
    await expect(without.machine.image(image)).rejects.toMatchObject({ reason: 'permission' })
  })

  it('answers an approval', async () => {
    const { machine } = await pair()
    const id = await start(machine, 'ask first')
    const thread = open(machine, id)
    const request = await until('the approval', () => thread.live?.requests[0])
    expect(request).toMatchObject({ kind: 'approval', detail: expect.stringContaining('rm -rf build') })
    await machine.respond(id, request.requestId, { decision: 'accept' })
    await until('the agent to go on', () => replies(thread.live).some(t => t.includes('Permission: yes')))
    await until('the approval to close', () => thread.live?.requests.length === 0)
    thread.close()
  })

  it('pairs with a code that allows less than asked, and says what is missing later', async () => {
    const scope = await pair(DEFAULT_PERMISSIONS, ['orchestration:read', 'orchestration:operate']).then(p => p.machine.session.scope, (e: Error) => e.message)
    expect(scope).toBe('orchestration:read orchestration:operate')
  })
})
