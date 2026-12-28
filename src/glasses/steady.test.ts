import * as sdk from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudio } from '../../test/fakeAudio'
import { glasses } from '../../test/glasses'
import { speaker } from '../audio/speaker'
import { DEFAULT_SETTINGS } from '../settings'
import { DemoMachine } from '../t3/demo'

/** What is on the glasses holds still, and each control does what it says, also when something else changes. */

const T = sdk.OsEventTypeList
type Glasses = Awaited<ReturnType<typeof glasses>>

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }) })
afterEach(() => { speaker.stop(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals() })

/** Opens the menu as the glasses report it: a tap, a hold, the menu covering the app, the touchpad let go. */
async function openMenu(g: Glasses) {
  g.now({ textEvent: {} } as never)
  await g.wait(400)
  g.now({ sysEvent: { eventType: T.LONG_PRESS_EVENT } } as never)
  await g.wait(50)
  await g.system(T.FOREGROUND_ENTER_EVENT)
  await g.release()
}
type Thread = { shell: Record<string, unknown> }
type Inside = { record: object; threads: Map<string, Thread>; publish(): void; emit(id: string): void }
/** Changes a demo thread as its agent, or another device, would. */
async function change(g: Glasses, id: string, shell: object, more: object = {}) {
  const demo = g.demo() as unknown as Inside
  const t = demo.threads.get(id)!
  Object.assign(t, more)
  t.shell = { ...t.shell, ...shell }
  demo.publish()
  demo.emit(id)
  await g.demo().poll()
}
const quiet = { status: 'completed', activityRunStatus: 'completed', pendingRuntimeRequest: null }
const question = { requests: [{ kind: 'question', requestId: 'r-d7', itemId: 'i', questions: [{ id: 'a', header: '', question: 'Which?', options: [{ label: 'x' }, { label: 'y' }] }] }] }
const approval = (options?: object[]) => ({ requests: [{ kind: 'approval', requestId: 'r-d2', itemId: 'i', what: 'Run a command?', detail: 'npm run db:migrate', options }] })
const reply = (text: string) => ({ id: 'n', role: 'assistant', text, streaming: false, createdAt: new Date().toISOString() })
async function say(g: Glasses) {
  await g.press()
  await g.speak()
  await g.speak()
  await g.release()
}
/** A second computer, Studio, beside the demo. `off` is what removing it or switching it off does. */
async function twoComputers(settings = {}) {
  const g = await glasses({ settings })
  const fleet = g.fleet as unknown as { recompute(now?: boolean): void; machines: Map<string, unknown> }
  const two = new DemoMachine({} as never, () => fleet.recompute())
  const inside = two as unknown as Inside
  Object.assign(inside.record, { id: 'two', label: 'Studio' })
  for (const t of inside.threads.values()) t.shell = { ...t.shell, title: `Studio ${t.shell.title}` }
  inside.publish()
  fleet.machines.set('two', two)
  two.start()
  fleet.recompute(true)
  await g.wait(500)
  return { g, off: async () => { two.stop(); fleet.machines.delete('two'); fleet.recompute(true); await g.wait(500) } }
}

describe('the menu of an ordinary thread, which the tap of its gesture opens', () => {
  it('has what the list offers for it, and the ways to everywhere else', async () => {
    const g = await glasses()
    await g.choose('Release notes')
    await openMenu(g)
    expect(g.menu()).toEqual(expect.arrayContaining(['Settle', 'Unpin thread', 'New thread', 'Dashboard']))
    await g.pick('Dashboard')
    expect(g.menu()).toEqual(expect.arrayContaining(['Threads', 'Usage', 'Scheduled tasks']))
  })
  it('has Snooze when there is room', async () => {
    const g = await glasses({ settings: { quickReplies: [] } })
    await g.open('Release notes')
    const snooze = vi.spyOn(g.demo(), 'snoozeThread')
    await g.pick('Snooze until tomorrow')
    expect(snooze).toHaveBeenCalledExactlyOnceWith('d3', expect.any(String))
  })
  it('keeps you here while a recording waits', async () => {
    const g = await glasses({ settings: { reviewBeforeSend: true } })
    await g.open('Release notes')
    await say(g)
    await g.wait(1000)
    expect(g.menu()).not.toContain('New thread')
    expect(g.menu()).not.toContain('Dashboard')
  })
})

describe('a countdown', () => {
  it('is not called off by a hold on its own, which is meant to say more', async () => {
    const g = await glasses({ settings: { sendDelay: 3 } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.open('Release notes')
    await say(g)
    await g.press()
    expect(g.text('status')).toBe('Still sending the last one. Then hold again.')
    await g.release()
    await g.wait(6000)
    expect(sent).toHaveBeenCalledOnce()
  })
  it('gives a spoken answer the time to cancel that a message has', async () => {
    const g = await glasses({ settings: { sendDelay: 5 } })
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('Something misheard')
    const respond = vi.spyOn(g.demo(), 'respond')
    await change(g, 'd7', {}, question)
    await g.choose('Pick a charting')
    await say(g)
    await g.wait(1000)
    expect(g.text('status')).toMatch(/^Sending in \d · swipe: now/)
    expect(g.screen()).toContain('You: Something misheard')
    await g.tap()
    await g.press()
    expect(g.text('status')).toBe('Cancelled. Nothing was sent.')
    await g.release()
    await g.wait(8000)
    expect(respond).not.toHaveBeenCalled()
    expect(g.screen()).toContain('Which?')
  })
  it('stops when the question is answered elsewhere', async () => {
    const g = await glasses({ settings: { sendDelay: 5 } })
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('The second one')
    const respond = vi.spyOn(g.demo(), 'respond')
    await change(g, 'd7', {}, question)
    await g.choose('Pick a charting')
    await say(g)
    await g.wait(1000)
    await change(g, 'd7', quiet, { requests: [] })
    await g.wait(300)
    expect(g.text('status')).toBe('Answered somewhere else. Yours was not sent.')
    await g.wait(8000)
    expect(respond).not.toHaveBeenCalled()
  })
  it('is left out for what you have checked', async () => {
    const g = await glasses({ settings: { sendDelay: 5, reviewBeforeSend: true } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.open('Release notes')
    await say(g)
    await g.confirm()
    await g.wait(500)
    expect(sent).toHaveBeenCalledOnce()
  })
})

it('sends a spoken answer that you hurry before its words are written down', async () => {
  const g = await glasses({ settings: { sendDelay: 0 } })
  let written: (text: string) => void = () => {}
  vi.spyOn(g.demo(), 'transcribe').mockImplementation(() => new Promise(resolve => { written = resolve }))
  const respond = vi.spyOn(g.demo(), 'respond')
  await change(g, 'd7', {}, question)
  await g.choose('Pick a charting')
  await say(g)
  await g.tap()
  expect(g.text('status')).toBe('Not sent yet · swipe: send · hold: cancel')
  await g.down()
  expect(g.text('status')).toContain('Writing down your words')
  await g.doubleTap()
  written('the second one')
  await g.wait(1000)
  expect(respond).toHaveBeenCalledExactlyOnceWith('d7', 'r-d7', { answers: { a: 'the second one' } })
})

describe('a recording', () => {
  it('is not thrown away by a swipe meant for a notification', async () => {
    const g = await glasses()
    await g.open('Release notes')
    await g.press()
    await g.speak()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.release()
    await g.wait(2000)
    g.now({ sysEvent: { eventType: T.FOREGROUND_ENTER_EVENT } } as never)
    await g.wait(100)
    await g.down()
    expect(g.text('status')).toMatch(/^Paused/)
    await g.wait(1500)
    await g.down()
    expect(g.text('status')).toBe('Recording discarded.')
  })
  it('in review stays in review when the microphone does not open to add to it', async () => {
    const g = await glasses({ settings: { reviewBeforeSend: true } })
    await g.open('Release notes')
    await say(g)
    g.bridge.audioControl.mockResolvedValueOnce(false as never)
    await g.press()
    await g.release()
    await g.wait(5000)
    await g.down()
    expect(g.text('status')).toMatch(/^tap: send/)
  })
})

describe('a computer that goes away', () => {
  it('is said before you speak, not after', async () => {
    const { g, off } = await twoComputers()
    await g.open('Studio Release')
    await off()
    await g.press()
    expect(g.text('status')).toBe('That computer is not connected any more.')
    expect(g.bridge.audioControl).not.toHaveBeenCalled()
  })
  it('is why an answer or a quick reply does nothing', async () => {
    const { g, off } = await twoComputers()
    await g.open('Studio Migrate')
    await g.wait(1000)
    await off()
    await g.confirm()
    await g.wait(1000)
    expect(g.text('status')).toBe('That computer is not connected any more.')
    const again = await twoComputers()
    await again.g.open('Studio Release')
    await again.off()
    await again.g.pick('Continue')
    expect(again.g.text('status')).toBe('That computer is not connected any more.')
  })
  it('leaves no thread behind for the next menu to act on', async () => {
    const g = await glasses()
    await g.open('Release notes')
    await g.wait(1000)
    await g.fleet.remove('demo')
    await g.wait(500)
    await g.fleet.startDemo()
    await g.wait(1000)
    await g.choose('Why did CI')
    const settle = vi.spyOn(g.demo(), 'settleThread')
    await g.pick('Settle')
    expect(settle).toHaveBeenCalledExactlyOnceWith('d4')
  })
  it.each([['thread', 'd3'], ['page', 'p1']])('and comes back goes on with the open %s', async (what, id) => {
    const g = await glasses()
    if (what === 'thread') await g.open('Release notes')
    else await g.pick('PRs & deploys')
    await g.wait(1000)
    await g.fleet.startDemo() // the old connection stops and a new one starts, as pairing again does
    await g.wait(1000)
    await change(g, id, quiet, { messages: [reply('Fresh from the agent')] })
    await g.wait(3000)
    expect(g.screen()).toContain('Fresh from the agent')
  })
})

describe('reading back', () => {
  it('keeps the lines still while more messages arrive than the thread shows', async () => {
    const g = await glasses()
    const said = (i: number) => ({ id: `m${i}`, role: i % 2 ? 'assistant' : 'user', streaming: false, createdAt: new Date(Date.now() + i).toISOString(), text: i % 2 ? Array.from({ length: 6 }, (_, k) => `Reply ${i} line ${k}`).join('\n') : `Ask ${i}` })
    let messages = Array.from({ length: 14 }, (_, i) => said(i))
    await change(g, 'd3', quiet, { messages })
    await g.open('Release notes')
    await g.wait(1000)
    for (let i = 0; i < 6; i++) await g.up()
    const top = g.text('body').split('\n')[0]
    for (let i = 14; i < 18; i++) {
      messages = [...messages, said(i)]
      await change(g, 'd3', { status: 'running', activityRunStatus: 'running' }, { messages })
      await g.wait(1000)
    }
    expect(g.text('body').split('\n')[0]).toBe(top)
    await g.tap()
    expect(g.screen()).toContain('Reply 17 line 5')
  })
  it('keeps your place when the tap was the start of the gesture for the menu', async () => {
    vi.stubGlobal('Audio', FakeAudio)
    const g = await glasses({ settings: { readAloud: { ...DEFAULT_SETTINGS.readAloud, enabled: true } } })
    const speech = vi.spyOn(g.demo(), 'speech').mockResolvedValue({ url: 'http://t3/speech.mp3', rate: 1 })
    await change(g, 'd3', quiet, { messages: [reply(Array.from({ length: 40 }, (_, i) => `Sentence number ${i}.`).join('\n\n'))] })
    await g.open('Release notes')
    await g.wait(1000)
    while (!g.text('body').includes('number 10.')) await g.up()
    await g.wait(1000)
    await openMenu(g)
    await g.pick('Read from here')
    expect(speech.mock.calls[0][0]).toMatch(/^Sentence number 10\./)
  })
})

describe('Undo settle', () => {
  it('is offered over the question that comes next', async () => {
    const g = await glasses()
    await g.pick('Settle')
    await g.wait(1200)
    await openMenu(g)
    expect(g.menu()).toContain('Undo settle')
  })
  it('works from a menu that was opened in time', async () => {
    const g = await glasses()
    const undo = vi.spyOn(g.demo(), 'unsettleThread')
    await g.choose('Release notes')
    await g.pick('Settle')
    await g.wait(3000)
    const item = g.menuItem('Undo settle')
    await openMenu(g)
    await g.wait(4000)
    await item()
    expect(undo).toHaveBeenCalledOnce()
  })
})

describe('an approval whose option has a warning', () => {
  const options = [{ decision: 'accept', label: 'Allow', warning: 'It changes the production database.' }, { decision: 'decline', label: 'Deny' }]
  it('shows it with that option', async () => {
    const g = await glasses()
    await change(g, 'd2', {}, approval(options))
    await g.open('Migrate billing')
    expect(g.lit()).toBe('Allow')
    expect(g.screen()).toContain('It changes the production database.')
    expect(g.flaws()).toEqual([])
  })
  it('is not allowed from the dashboard, which has no room for it', async () => {
    const g = await glasses({ settings: { startPage: 'dashboard' } })
    const respond = vi.spyOn(g.demo(), 'respond')
    await change(g, 'd7', quiet, { requests: [] })
    await change(g, 'd2', {}, approval(options))
    await g.wait(1000)
    for (let i = 0; i < 3 && !g.screen().includes('production database'); i++) await g.confirm()
    expect(g.screen()).toContain('It changes the production database.')
    expect(respond).not.toHaveBeenCalled()
  })
})

describe('a quick reply that failed', () => {
  it('goes as the same message when picked again right away, and as a new one later', async () => {
    const g = await glasses()
    const sent = vi.spyOn(g.demo(), 'sendText').mockRejectedValueOnce(new Error('The connection dropped.'))
    await g.open('Release notes')
    await g.pick('Continue')
    expect(g.text('status')).toBe('The connection dropped.')
    await g.pick('Continue')
    expect(sent.mock.calls[1][2]).toEqual(sent.mock.calls[0][2])
    await g.wait(5000)
    await g.pick('Continue')
    expect(sent.mock.calls[2][2]).not.toEqual(sent.mock.calls[0][2])
  })
})

it('goes on taking taps and holds when the clock of the phone is set back', async () => {
  const g = await glasses()
  await g.open('Release notes')
  await g.doubleTap()
  vi.setSystemTime(Date.now() - 600_000)
  await g.choose('Why did CI')
  await g.press()
  await g.speak()
  expect(g.text('status')).toContain('REC')
  await g.release()
  await g.wait(6000)
  vi.setSystemTime(Date.now() - 600_000)
  await g.doubleTap()
  await g.open('Release notes')
  expect(g.text('head')).toContain('Release notes')
})
