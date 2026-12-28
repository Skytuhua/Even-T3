import * as sdk from '@evenrealities/even_hub_sdk'
import type { EvenHubEvent } from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDeepgram } from '../../test/fakeDeepgram'
import { speech } from '../../test/t3Server'
import { Fleet } from '../fleet'
import type { DEFAULT_SETTINGS } from '../settings'
import { GlassesController } from './controller'

/** Seeing your words on the glasses while you speak, with the demo machine and a pretend Deepgram. */

const T = sdk.OsEventTypeList
interface Page { textObject?: Array<{ containerName?: string; content?: string }> }

async function glasses(settings: Partial<typeof DEFAULT_SETTINGS> = {}, key = 'good-key') {
  const deepgram = fakeDeepgram()
  const data = new Map<string, string>()
  const store = { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => void data.set(k, v), remove: async (k: string) => void data.delete(k) }
  const fleet = new Fleet(deepgram.net, store, 'test')
  await fleet.init()
  await fleet.startDemo()
  await fleet.updateSettings({ sendDelay: 0, ...settings })
  if (key) await fleet.dictation.setKey(key)
  const boxes = new Map<string, string>()
  let handler: (event: EvenHubEvent) => void = () => {}
  const show = (next: Page) => { boxes.clear(); for (const b of next.textObject ?? []) boxes.set(b.containerName!, b.content ?? '') }
  const audioControl = vi.fn(async (_on: boolean) => true)
  const bridge = {
    onEvenHubEvent: (fn: typeof handler) => { handler = fn; return () => {} },
    createStartUpPageContainer: async (p: Page) => { show(p); return 0 },
    rebuildPageContainer: async (p: Page) => { show(p); return true },
    textContainerUpgrade: async (b: { containerName?: string; content?: string }) => { boxes.set(b.containerName!, b.content ?? ''); return true },
    updateImageRawData: async () => 'success', shutDownPageContainer: async () => true, audioControl,
  }
  await new GlassesController(sdk, bridge as never, fleet, store).start()
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const send = async (event: unknown, ms = 400) => { handler(event as EvenHubEvent); await wait(ms) }
  // The demo never listens in, so here it stands in for a computer of your own.
  vi.spyOn(fleet, 'demoActive', 'get').mockReturnValue(false)
  const demo = fleet.machine('demo')!
  const g = {
    ...deepgram, fleet, wait, audioControl,
    reply: vi.spyOn(demo, 'sendText').mockResolvedValue(undefined as never),
    server: vi.spyOn(demo, 'transcribe').mockResolvedValue('words from T3'),
    text: (name: string) => boxes.get(name) ?? '',
    /** What you say, lit under the chat: every row down to the last one with words. */
    said: () => g.text('selected').trimEnd().split('\n'),
    screen: () => [...boxes.values()].join('\n'),
    tap: () => send({ textEvent: {} }),
    down: () => send({ textEvent: { eventType: T.SCROLL_BOTTOM_EVENT } }),
    doubleTap: () => send({ sysEvent: { eventType: T.DOUBLE_CLICK_EVENT } }),
    /** A hold right after a tap opens the menu, so this waits first. */
    async hold() { await wait(400); await send({ sysEvent: { eventType: T.LONG_PRESS_EVENT } }) },
    letGo: () => send({ sysEvent: { eventType: T.LONG_PRESS_RELEASE_EVENT } }, 1500),
    speak: () => send({ audioEvent: { audioPcm: speech() } }),
    sent: () => g.reply.mock.calls.map(c => c[1]),
    async open(title: string) {
      for (let i = 0; i < 25 && !g.text('selected').includes(title); i++) await g.down()
      await g.tap()
    },
  }
  return g
}

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }) })
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers() })

describe('live words on the glasses', () => {
  it('shows what you say under the chat while you say it, then sends those words', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    g.say('make the button', 'green please')
    await g.hold()
    await g.speak()
    expect(g.said().at(-1)).toBe('You: make the button')
    expect(g.said()).toHaveLength(8)
    await g.speak()
    expect(g.said().at(-1)).toBe('You: make the button green please')
    expect(g.text('status')).toContain('● REC')
    await g.letGo()
    expect(g.sent()).toHaveLength(1)
    expect(g.sent()[0]).toContain('make the button green please')
    expect(g.server).not.toHaveBeenCalled()
    expect(g.fetch).not.toHaveBeenCalled()
    expect(g.text('selected')).toBe('')
  })

  it('keeps the words up for review, where they can be added to or thrown away', async () => {
    const g = await glasses({ reviewBeforeSend: true })
    await g.open('Tidy the product page')
    g.say('rename it', 'to basket')
    await g.hold(); await g.speak(); await g.letGo()
    expect(g.text('status')).toContain('tap: send')
    expect(g.text('selected')).toContain('rename it')
    expect(g.sent()).toHaveLength(0)
    await g.hold(); await g.speak(); await g.letGo()
    expect(g.text('selected')).toContain('rename it to basket')
    await g.tap()
    await g.wait(1500)
    expect(g.sent()[0]).toContain('rename it to basket')

    g.say('never mind')
    await g.hold(); await g.speak(); await g.letGo()
    await g.doubleTap()
    expect(g.screen()).not.toContain('never mind')
    await g.wait(5000)
    expect(g.sent()).toHaveLength(1)
    expect(g.sockets.every(s => s.readyState === 3)).toBe(true)
  })

  it('hands the whole recording to Deepgram when the live connection is lost', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    await g.hold(); await g.speak()
    g.sockets[0].drop()
    await g.speak(); await g.letGo()
    expect(g.fetch).toHaveBeenCalledOnce()
    expect(g.sent()[0]).toContain('words from the recording')
  })

  it('uses the T3 machine when Deepgram cannot help, and says why once', async () => {
    const g = await glasses({ voiceLanguage: 'es' }, 'bad-key')
    await g.open('Tidy the product page')
    await g.hold(); await g.speak(); await g.letGo()
    expect(g.sent()[0]).toContain('words from T3')
    expect(g.server).toHaveBeenCalledWith(expect.anything(), 'es')
    expect(g.text('status')).toBe('Sent: words from T3')
    await g.wait(5000)
    expect(g.text('status')).toContain('Deepgram: check key')
    const tries = g.sockets.length
    await g.hold(); await g.speak(); await g.letGo()
    expect(g.sent()).toHaveLength(2)
    expect(g.sockets).toHaveLength(tries)
  })

  it('works as before without a key', async () => {
    const g = await glasses({}, '')
    await g.open('Tidy the product page')
    await g.hold(); await g.speak(); await g.letGo()
    expect(g.sockets).toHaveLength(0)
    expect(g.sent()[0]).toContain('words from T3')
  })

  it('drops the connection after silence, a message too short, or a microphone that will not open', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    await g.hold(); await g.letGo()
    expect(g.sent()).toHaveLength(0)
    g.audioControl.mockResolvedValueOnce(false)
    await g.hold(); await g.letGo()
    expect(g.text('status')).toContain('Mic unavailable')
    await g.wait(1000)
    expect(g.sockets).toHaveLength(2)
    expect(g.sockets.every(s => s.readyState === 3)).toBe(true)
    expect(g.server).not.toHaveBeenCalled()
  })

  it('keeps only the last lines of a long message on screen', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    g.say(Array.from({ length: 80 }, (_, i) => `word${i}`).join(' '))
    await g.hold(); await g.speak()
    const rows = g.said()
    expect(rows).toHaveLength(8)
    expect(rows.at(-1)).toContain('word79')
    expect(rows.at(-4)).toMatch(/^…/)
  })

  it('listens for the names in the thread', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    await g.hold()
    expect(new URL(g.sockets[0].url).searchParams.getAll('keyterm')).toContain('T3 Code')
    expect(new URL(g.sockets[0].url).searchParams.getAll('keyterm').length).toBeGreaterThan(6)
  })

  it('shows them on the new thread screen too', async () => {
    const g = await glasses()
    for (let i = 0; i < 25 && !g.text('selected').includes('New thread'); i++) await g.down()
    await g.tap()
    expect(g.text('head')).toContain('New thread')
    g.say('write a script')
    await g.hold(); await g.speak()
    expect(g.text('rows')).toBe('You: write a script')
  })
  it('leaves Deepgram out of the demo: nothing you say there leaves the phone', async () => {
    const g = await glasses()
    vi.restoreAllMocks()
    expect(g.fleet.demoActive).toBe(true)
    const heard = vi.spyOn(g.fleet.machine('demo')!, 'sendVoice')
    await g.open('Tidy the product page')
    await g.hold(); await g.speak(); await g.letGo()
    expect(g.sockets).toHaveLength(0)
    expect(g.fetch).not.toHaveBeenCalled()
    expect(heard).toHaveBeenCalledOnce()
  })
})
