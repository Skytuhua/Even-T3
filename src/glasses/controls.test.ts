import * as sdk from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudio } from '../../test/fakeAudio'
import { glasses } from '../../test/glasses'
import { speaker } from '../audio/speaker'
import { DEFAULT_SETTINGS } from '../settings'
import { usePen } from './heading'

/**
 * Every control on every screen: what a tap, a double tap, a swipe each way, a hold and the menu do there, that
 * the bottom line says so in full, and how few of them it takes to get something done.
 */

const T = sdk.OsEventTypeList
type Glasses = Awaited<ReturnType<typeof glasses>>
const READ_ALOUD = { readAloud: { ...DEFAULT_SETTINGS.readAloud, enabled: true } }

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }) })
afterEach(() => { usePen(null); speaker.stop(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals() })

/** Each screen: how to get there from the list, and a text that shows you are there. */
const SCREENS: Record<string, { go: (g: Glasses) => Promise<unknown>; is: RegExp }> = {
  list: { go: async () => {}, is: /1 of 11/ },
  'New thread, in the list': { go: g => g.up(), is: /Hold and say what it should do/ },
  thread: { go: g => g.open('Why did CI'), is: /cache key changed/ },
  'a thread at work': { go: g => g.open('Fix flaky checkout'), is: /Working \d/ },
  'a thread with pictures': { go: g => g.open('Tidy the product'), is: /tap: see 3 pictures/ },
  approval: { go: g => g.tap(), is: /Allow\n[^]*Deny/ },
  question: { go: g => g.open('Pick a charting'), is: /question 1 of 2/ },
  'question with checkboxes': { go: async g => { await g.open('Pick a charting'); await g.tap() }, is: /question 2 of 2/ },
  'new thread': { go: g => g.pick('New thread'), is: /Let go to start/ },
  'new page': { go: g => g.pick('New page by voice'), is: /what the page should show/ },
  dashboard: { go: g => g.pick('Dashboard'), is: /Needs you/ },
  'dashboard, choosing': { go: async g => { await g.pick('Dashboard'); await g.tap() }, is: /^tap: allow/m },
  'dashboard, a machine': { go: async g => { await g.pick('Dashboard'); await g.down() }, is: /Next run/ },
  usage: { go: g => g.pick('Usage'), is: /Claude[^]*Codex/ },
  accounts: { go: async g => { await g.pick('Usage'); await g.tap() }, is: /Claude accounts/ },
  tasks: { go: g => g.pick('Scheduled tasks'), is: /^tap: run now/m },
  'a page of your own': { go: g => g.pick('PRs & deploys'), is: /PRs waiting on review/ },
}
async function at(name: string, settings = {}) {
  const g = await glasses({ settings })
  await SCREENS[name].go(g)
  await g.wait(1000)
  expect(g.screen(), name).toMatch(SCREENS[name].is)
  return g
}
const GESTURES = ['tap', 'doubleTap', 'down', 'up'] as const

describe('what every screen has in common', () => {
  for (const name of Object.keys(SCREENS)) {
    it(`${name}: is drawn within the limits, and says in full what you can do`, async () => {
      const g = await at(name)
      expect(g.flaws()).toEqual([])
      expect(g.text('status')).toMatch(/tap|swipe|hold|Working/)
      // What an agent is running may be cut; what you can do may not.
      if (!g.text('status').includes('Working')) expect(g.text('status')).not.toContain('…')
    })

    it(`${name}: every gesture leaves a sound screen, and double taps lead back to the list`, async () => {
      for (const gesture of GESTURES) {
        const g = await at(name)
        await g[gesture]()
        await g.wait(1000)
        if (g.bridge.shutDownPageContainer.mock.calls.length) { expect([name, gesture]).toEqual([expect.stringMatching(/list$/), 'doubleTap']); continue }
        expect(g.flaws(), gesture).toEqual([])
        expect(g.screen().trim(), gesture).not.toBe('')
        let taps = 0
        const onList = () => g.menu().includes('Snooze until tomorrow') && !g.menu().includes('Record hands-free')
        while (!onList() && taps < 6) { await g.doubleTap(); await g.wait(1000); taps++ }
        expect(taps, `${gesture}: ${g.screen()}`).toBeLessThanOrEqual(4)
      }
    })

    it(`${name}: a hold talks, or says where to, and letting go too soon sends nothing`, async () => {
      const g = await at(name, { sendDelay: 0 })
      const sent = [vi.spyOn(g.demo(), 'sendVoice'), vi.spyOn(g.demo(), 'sendText'), vi.spyOn(g.demo(), 'launch'), vi.spyOn(g.demo(), 'respond')]
      await g.press()
      expect(g.text('status')).toMatch(/^● REC|^Hold talks to a thread|^Tap to choose a thread/)
      expect(g.text('status')).not.toContain('…')
      expect(g.flaws()).toEqual([])
      await g.release()
      await g.wait(3000)
      for (const send of sent) expect(send).not.toHaveBeenCalled()
      expect(g.text('status')).not.toContain('REC')
    })

    it(`${name}: every menu item does something or says why not`, async () => {
      const names = (await at(name)).menu()
      for (const item of names) {
        const g = await at(name)
        const before = g.screen()
        const acted = [vi.spyOn(g.demo(), 'sendText'), vi.spyOn(g.demo(), 'poll'), vi.spyOn(g.demo(), 'refreshInsights')]
        await g.pick(item!)
        await g.wait(300)
        expect(g.flaws(), item).toEqual([])
        expect(g.screen() !== before || acted.some(a => a.mock.calls.length), item).toBe(true)
      }
    })
  }

  it('offers a menu everywhere, with a way to every other page from where a tap on the list may have led', async () => {
    for (const name of Object.keys(SCREENS)) expect((await at(name)).menu().length, name).toBeGreaterThan(0)
    for (const name of ['list', 'approval', 'question', 'new thread']) expect((await at(name)).menu(), name).toEqual(expect.arrayContaining(['Dashboard', 'Usage', 'Scheduled tasks', 'PRs & deploys']))
  })
})

describe('how few movements it takes', () => {
  it('to see what needs you most: none', async () => {
    const g = await glasses()
    expect(g.text('selected')).toContain('Migrate billing')
    expect(g.text('body')).toContain('Run a command? pnpm db:migrate')
  })
  it('to answer it: a tap to open it, a tap to allow', async () => {
    const g = await glasses()
    const respond = vi.spyOn(g.demo(), 'respond')
    await g.tap()
    await g.confirm()
    expect(respond).toHaveBeenCalledExactlyOnceWith('d2', 'r-d2', { decision: 'accept' })
  })
  it('to answer everything that waits: nothing between one answer and the next but going back', async () => {
    const g = await glasses()
    const respond = vi.spyOn(g.demo(), 'respond')
    await g.tap()
    await g.tap()
    // Without waiting for the first answer to arrive.
    await g.doubleTap()
    await g.tap()
    expect(g.text('head')).toContain('Pick a charting')
    await g.tap()
    await g.tap()
    await g.choose('Done')
    await g.confirm()
    expect(respond).toHaveBeenCalledTimes(2)
  })
  it('to open any thread: one swipe for each thread above it, and a tap', async () => {
    const g = await glasses()
    const { length } = (await glasses()).fleet.state.threads
    for (let i = 0; i < length; i++) {
      const title = g.text('selected').replace(/^[★▶■●□] /, '').split(/ {3,}/)[0]
      await g.tap()
      expect(g.text('head')).toContain(title.slice(0, 20))
      await g.doubleTap()
      while (!g.text('selected').includes(title)) await g.doubleTap() // from a question by way of its thread
      await g.down()
    }
  })
  it('to talk to the thread on the card: a hold', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.choose('Release notes')
    await g.press()
    expect(g.text('head')).toContain('Release notes')
    await g.speak()
    await g.release()
    expect(sent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'd3' }), expect.anything(), expect.anything(), expect.anything())
  })
  it('to start a new thread by voice: a swipe up and a hold', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    const launch = vi.spyOn(g.demo(), 'launch')
    await g.up()
    await g.press()
    expect(g.text('head')).toContain('New thread')
    await g.speak()
    await g.release()
    expect(launch).toHaveBeenCalledOnce()
  })
  it('to answer by voice: a hold on the card, straight onto the question', async () => {
    const g = await glasses()
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('Something lighter')
    await g.choose('Pick a charting')
    await g.press()
    expect(g.text('prompt')).toContain('Which charting library')
    await g.speak()
    await g.release()
    await g.wait(1000)
    expect(g.text('head')).toContain('question 2 of 2')
  })
  it('to say something about an approval instead of answering it: a hold', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.tap()
    expect(g.text('status')).toMatch(/^tap: choose · hold: talk · double tap: thread/)
    await g.press()
    await g.speak()
    await g.release()
    expect(sent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'd2' }), expect.anything(), expect.anything(), expect.anything())
  })
  it('to come back: a double tap, with the thread you left still on the card', async () => {
    const g = await glasses()
    await g.open('Why did CI')
    await g.doubleTap()
    expect(g.text('selected')).toContain('Why did CI')
  })
})

describe('the list while things change', () => {
  /** Changes a demo thread as its agent would. */
  async function change(g: Glasses, id: string, shell: object) {
    const demo = g.demo() as unknown as { threads: Map<string, { shell: object }>; publish(): void }
    const t = demo.threads.get(id)!
    t.shell = { ...t.shell, ...shell }
    demo.publish()
    await g.demo().poll()
  }
  const asks = { status: 'waiting', activityRunStatus: 'waiting', pendingRuntimeRequest: { kind: 'approval' }, updatedAt: '2026-12-22T10:00:00Z' }

  it('puts a thread that starts to need you on the card, if you have not swiped', async () => {
    const g = await glasses()
    for (const id of ['d2', 'd7']) await change(g, id, { status: 'completed', activityRunStatus: 'completed', pendingRuntimeRequest: null })
    await g.wait(2000)
    expect(g.text('selected')).toContain('Fix flaky checkout')
    await change(g, 'd3', asks)
    await g.wait(2000)
    expect(g.text('selected')).toContain('Release notes')
  })
  it('leaves the card alone once you have, and only says how many need you', async () => {
    const g = await glasses()
    await g.choose('Why did CI')
    await change(g, 'd3', asks)
    await g.wait(2000)
    expect(g.text('selected')).toContain('Why did CI')
    expect(g.text('head')).toContain('3 need you')
  })
  it('acts on the thread you saw when the card changes just before your tap', async () => {
    const g = await glasses()
    for (const id of ['d2', 'd7']) await change(g, id, { status: 'completed', activityRunStatus: 'completed', pendingRuntimeRequest: null })
    await g.wait(2000)
    await change(g, 'd3', asks)
    for (let i = 0; i < 20 && !g.text('selected').includes('Release notes'); i++) await g.wait(100)
    await g.tap()
    expect(g.text('head')).toContain('Fix flaky checkout')
  })
  it('shows the latest reply of the thread on the card once you rest on it', async () => {
    const g = await glasses()
    const seen = vi.spyOn(g.demo(), 'watch')
    await g.down()
    await g.down()
    await g.down()
    await g.wait(1000)
    expect(g.text('selected')).toContain('Release notes')
    expect(g.text('body')).toContain('Highlights: search is 3x faster')
    expect(seen.mock.calls.at(-1)![1]).toMatchObject({ replyFor: 'd3' })
  })
  it('offers to talk to a group only when one of its threads runs it', async () => {
    for (const led of [true, false]) {
      const g = await glasses({ settings: { sendDelay: 0 } })
      const group = { id: 'g', name: 'Platform work' }
      await change(g, 'o1', { group, createdBy: led ? 'agent' : 'user' })
      await change(g, 'o2', { group, createdBy: 'user' })
      const sent = vi.spyOn(g.demo(), 'sendVoice')
      await g.choose('Platform work')
      expect(g.text('status').includes('hold: talk to it')).toBe(led)
      await g.press()
      await g.speak()
      await g.release()
      if (led) expect(sent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'o2' }), expect.anything(), expect.anything(), expect.anything())
      else expect(g.text('status')).toBe('Open the group first, then hold on a thread.')
    }
  })
  it('starts at the top again when you come back after a while', async () => {
    const g = await glasses()
    await g.choose('Why did CI')
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.wait(5_000)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    expect(g.text('selected')).toContain('Why did CI')
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.wait(60_000)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    expect(g.text('selected')).toContain('Migrate billing')
  })
})

describe('the menu, opened with a tap and then a hold', () => {
  /** As the glasses report it: the tap, the hold, the menu covering the app, and the touchpad let go. */
  async function openMenu(g: Glasses) {
    g.now({ textEvent: {} } as never)
    await g.wait(300)
    g.now({ sysEvent: { eventType: T.LONG_PRESS_EVENT } } as never)
    await g.wait(50)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    await g.release()
  }
  it('never starts a recording, on any screen', async () => {
    for (const name of Object.keys(SCREENS)) {
      const g = await at(name)
      const mic = g.bridge.audioControl
      await openMenu(g)
      await g.system(T.FOREGROUND_EXIT_EVENT)
      await g.wait(2000)
      expect(mic.mock.calls.filter(([on]: unknown[]) => on === true), name).toHaveLength(0)
      expect(g.text('status'), name).not.toMatch(/REC|Paused/)
    }
  })
  it('acts on the thread that was on the card, even if the list moved while it was open', async () => {
    const g = await glasses()
    await g.choose('Release notes')
    const settle = g.menuItem('Settle')
    await g.system(T.FOREGROUND_ENTER_EVENT)
    const demo = g.demo() as unknown as { threads: Map<string, { shell: object }>; publish(): void }
    demo.threads.get('d4')!.shell = { ...demo.threads.get('d4')!.shell, status: 'waiting', activityRunStatus: 'waiting', pendingRuntimeRequest: { kind: 'approval' } }
    demo.publish()
    await g.demo().poll()
    await g.wait(3000)
    await settle()
    expect(g.fleet.state.threads.some(t => t.id === 'd3')).toBe(false)
    expect(g.fleet.state.threads.some(t => t.id === 'd4')).toBe(true)
  })
  it('does not lose a recording that a notification interrupts', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.press()
    await g.release()
    await g.wait(3000)
    await g.press()
    await g.speak()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.wait(2000)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    expect(g.text('status')).toMatch(/^Paused/)
    await g.confirm()
    expect(sent).toHaveBeenCalledOnce()
  })
})

describe('the drawn heading', () => {
  const draw = () => usePen({ width: (text, size) => text.length * size * 0.5, paint: (placed, w, h) => Uint8Array.from({ length: w * h }, (_, i) => placed.reduce((sum, p) => sum + p.x + p.text.length, i) % 256) })
  /** The demo reads its threads again now and then, so only what a gesture sends counts. */
  async function drawn(answer: unknown = 'success') {
    draw()
    const g = await glasses()
    const pictures = vi.spyOn(g.bridge, 'updateImageRawData').mockResolvedValue(answer as never)
    await g.open('Release notes')
    return { g, pictures }
  }

  it('is sent as two pictures when a screen opens, and not again as you scroll', async () => {
    const { g, pictures } = await drawn()
    expect(g.text('head')).toBe('')
    expect(pictures.mock.calls.length).toBeGreaterThanOrEqual(1)
    expect(g.flaws()).toEqual([])
    pictures.mockClear()
    await g.up()
    await g.down()
    expect(pictures).not.toHaveBeenCalled()
  })
  it('is not sent again as you move through the list', async () => {
    const { g, pictures } = await drawn()
    await g.doubleTap()
    await g.wait(1000)
    pictures.mockClear()
    for (let i = 0; i < 4; i++) await g.down()
    expect(pictures).not.toHaveBeenCalled()
  })
  it('turns into plain words if the glasses keep refusing it', async () => {
    const { g } = await drawn('sendFailed')
    await g.wait(5000)
    expect(g.text('head')).toContain('Release notes for 2.4')
    expect(g.flaws()).toEqual([])
    await g.doubleTap()
    expect(g.text('head')).toContain('2 need you')
  })
  it('is plain words when you turn it off', async () => {
    draw()
    const g = await glasses({ settings: { drawnTitles: false } })
    expect(g.text('head')).toContain('2 need you')
  })
})

describe('any gestures in any order', () => {
  /** The same "random" numbers every run. */
  const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`never breaks the screen or leaves the app by surprise (${seed})`, async () => {
      vi.stubGlobal('Audio', FakeAudio)
      const g = await glasses({ settings: { sendDelay: seed % 3, reviewBeforeSend: seed % 2 === 0, ...(seed % 3 === 0 ? READ_ALOUD : {}) } })
      vi.spyOn(g.demo(), 'speech').mockResolvedValue({ url: 'http://t3/speech.mp3', rate: 1 } as never)
      const roll = dice(seed)
      const trail: string[] = []
      const moves: Array<[string, () => Promise<unknown>]> = [
        ['tap', g.tap], ['tap', g.tap], ['down', g.down], ['down', g.down], ['up', g.up], ['double tap', g.doubleTap],
        ['talk', async () => { await g.press(); await g.speak(); await g.release() }],
        ['menu', async () => { const names = g.menu(); if (names.length) await g.pick(names[Math.floor(roll() * names.length)]!) }],
        ['notification', async () => { await g.system(T.FOREGROUND_EXIT_EVENT); await g.system(T.FOREGROUND_ENTER_EVENT) }],
        ['wait', () => g.wait(5000)],
      ]
      for (let i = 0; i < 250; i++) {
        const [name, move] = moves[Math.floor(roll() * moves.length)]
        const before = g.screen()
        trail.push(name)
        await move()
        expect(g.flaws(), trail.slice(-8).join(', ')).toEqual([])
        expect(g.screen().trim(), trail.slice(-8).join(', ')).not.toBe('')
        if (g.bridge.shutDownPageContainer.mock.calls.length) {
          // Only a double tap on the list leaves.
          expect(name).toBe('double tap')
          expect(before).toMatch(/needs? you|working|All quiet/)
          expect(before).toMatch(/done|needs you|new reply|New thread/)
          g.bridge.shutDownPageContainer.mockClear()
        }
      }
    }, 20_000)
  }
})
