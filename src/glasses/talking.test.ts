import * as sdk from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudio } from '../../test/fakeAudio'
import { glasses } from '../../test/glasses'
import { speaker } from '../audio/speaker'
import { DEFAULT_SETTINGS } from '../settings'

/** What you say is never lost, never sent by accident, and never sent somewhere else. */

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
async function say(g: Glasses) {
  await g.press()
  await g.speak()
  await g.speak()
  await g.release()
}
/** Changes a demo thread as its agent, or another device, would. */
async function change(g: Glasses, id: string, shell: object, more: object = {}) {
  const demo = g.demo() as unknown as { threads: Map<string, { shell: object }>; publish(): void; emit(id: string): void }
  const t = demo.threads.get(id)!
  Object.assign(t, more)
  t.shell = { ...t.shell, ...shell }
  demo.publish()
  demo.emit(id)
  await g.demo().poll()
}
const quiet = { status: 'completed', activityRunStatus: 'completed', pendingRuntimeRequest: null }
const readAloud = { ...DEFAULT_SETTINGS.readAloud, enabled: true }

describe('the menu gesture while a recording waits', () => {
  it.each([
    ['in review, 3 s to cancel', true, 3], ['in review, sent at once', true, 0],
    ['paused by a notification, 3 s to cancel', false, 3], ['paused by a notification, sent at once', false, 0],
    ['hands-free, 3 s to cancel', false, 3], ['hands-free, sent at once', false, 0],
  ] as const)('neither sends nor loses it: %s', async (name, reviewBeforeSend, sendDelay) => {
    const g = await glasses({ settings: { reviewBeforeSend, sendDelay } })
    const sent = [vi.spyOn(g.demo(), 'sendVoice'), vi.spyOn(g.demo(), 'sendText')]
    await g.open('Release notes')
    await g.wait(1000)
    if (name.startsWith('hands')) { await g.pick('Record hands-free'); await g.speak(); await g.speak() }
    else {
      await g.press()
      await g.speak()
      await g.speak()
      if (name.startsWith('paused')) { await g.system(T.FOREGROUND_EXIT_EVENT); await g.system(T.FOREGROUND_ENTER_EVENT) }
      await g.release()
    }
    await g.wait(2000)
    await openMenu(g)
    await g.wait(5000)
    for (const send of sent) expect(send).not.toHaveBeenCalled()
    expect(g.menu()).toEqual(expect.arrayContaining(['Send recording', 'Discard recording']))
    await g.pick('Send recording')
    await g.wait(6000)
    expect(sent[0]).toHaveBeenCalledOnce()
  })
  it('says that it is sending as soon as you tap, and a swipe after that hurries it', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.open('Release notes')
    await g.press()
    await g.speak()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    await g.release()
    await g.wait(2000)
    g.now({ textEvent: {} } as never)
    await g.wait(50)
    expect(g.text('status')).toMatch(/^Sending…/)
    await g.down()
    expect(sent).toHaveBeenCalledOnce()
  })
})

describe('a message that does not go out', () => {
  async function failed(error = new Error('The connection to T3 dropped.')) {
    const g = await glasses({ settings: { sendDelay: 0 } })
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('Three minutes of dictation')
    const sent = vi.spyOn(g.demo(), 'sendText').mockRejectedValueOnce(error)
    await g.open('Release notes')
    await say(g)
    await g.wait(500)
    return { g, sent }
  }
  it('says why, then what to do, and keeps your words on the screen', async () => {
    const { g } = await failed()
    expect(g.text('status')).toBe('The connection to T3 dropped.')
    await g.wait(5000)
    expect(g.text('status')).toBe('Not sent · swipe: try again · hold: discard')
    expect(g.screen()).toContain('Three minutes of dictation')
  })
  it('goes out on a swipe, as the same message, so that T3 cannot show it twice', async () => {
    const { g, sent } = await failed()
    await g.down()
    await g.wait(1000)
    expect(sent).toHaveBeenCalledTimes(2)
    expect(sent.mock.calls[1]).toEqual(sent.mock.calls[0])
    expect(sent.mock.calls[1][2]).toMatchObject({ commandId: expect.any(String), messageId: expect.any(String) })
    expect(g.text('status')).toContain('Sent: Three minutes')
  })
  it('is dropped on a hold, and only then can you say something else', async () => {
    const { g, sent } = await failed()
    await g.press()
    expect(g.text('status')).toBe('Voice message discarded.')
    await g.release()
    await say(g)
    await g.wait(1000)
    expect(sent).toHaveBeenCalledTimes(2)
    expect(sent.mock.calls[1][2]).not.toEqual(sent.mock.calls[0][2])
  })
  it('starts one new thread, not two, when that is what failed', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('Add dark mode')
    const launch = vi.spyOn(g.demo(), 'launch').mockRejectedValueOnce(new Error('T3 did not answer in time.'))
    await g.up()
    await say(g)
    await g.wait(500)
    await g.down()
    await g.wait(1000)
    expect(launch).toHaveBeenCalledTimes(2)
    expect(launch.mock.calls[1][0].ids).toEqual(launch.mock.calls[0][0].ids)
    expect(launch.mock.calls[0][0].ids).toMatchObject({ threadId: expect.any(String) })
  })
})

describe('what the microphone hears', () => {
  const playing = () => {
    vi.stubGlobal('Audio', FakeAudio)
    ;(speaker as unknown as { audio: null }).audio = null
  }
  it('is you, not a reply read aloud: that waits, and goes on after your message', async () => {
    playing()
    const g = await glasses({ settings: { readAloud, sendDelay: 0 } })
    vi.spyOn(g.demo(), 'speech').mockResolvedValue({ url: 'http://t3/reply.mp3', rate: 1 })
    await g.open('Release notes')
    await g.pick('Read latest reply')
    expect(speaker.state).toBe('playing')
    await g.press()
    await g.speak()
    expect(g.text('status')).toContain('REC')
    expect(speaker.state).toBe('paused')
    await g.release()
    await g.wait(2500)
    expect(speaker.state).toBe('playing')
  })
  it('stays paused when you had paused it yourself', async () => {
    playing()
    const g = await glasses({ settings: { readAloud, sendDelay: 0 } })
    vi.spyOn(g.demo(), 'speech').mockResolvedValue({ url: 'http://t3/reply.mp3', rate: 1 })
    await g.open('Release notes')
    await g.pick('Read latest reply')
    speaker.pause()
    await say(g)
    await g.wait(4000)
    expect(speaker.state).toBe('paused')
  })
  it('is not asked for when the pairing can only read', async () => {
    const g = await glasses()
    vi.spyOn(g.demo(), 'canOperate', 'get').mockReturnValue(false)
    await g.open('Release notes')
    await g.press()
    expect(g.bridge.audioControl).not.toHaveBeenCalled()
    expect(g.text('status')).toContain('read')
  })
  it('stays an answer when the question is answered elsewhere as the microphone closes', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('The second one')
    const text = vi.spyOn(g.demo(), 'sendText')
    await g.choose('Pick a charting')
    await g.press()
    await g.speak()
    g.bridge.audioControl.mockImplementation((() => new Promise(resolve => setTimeout(() => resolve(true), 300))) as never)
    g.now({ sysEvent: { eventType: T.LONG_PRESS_RELEASE_EVENT } } as never)
    await g.wait(100)
    await change(g, 'd7', quiet, { requests: [] })
    await g.wait(1000)
    expect(g.text('status')).toBe('Answered somewhere else. Yours was not sent.')
    await g.wait(3000)
    expect(text).not.toHaveBeenCalled()
  })
  it('is all there when a notification interrupts as it opens and you hold again', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    let on = false
    g.bridge.audioControl.mockImplementation(((open: boolean) => new Promise(resolve => setTimeout(() => { on = open; resolve(true) }, 900))) as never)
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.open('Release notes')
    await g.wait(400)
    g.now({ sysEvent: { eventType: T.LONG_PRESS_EVENT } } as never)
    await g.wait(100)
    g.now({ sysEvent: { eventType: T.DOUBLE_CLICK_EVENT } } as never) // meant for the notification
    await g.wait(700)
    g.now({ sysEvent: { eventType: T.LONG_PRESS_EVENT } } as never)
    await g.wait(2000)
    expect(on).toBe(true)
    await g.speak()
    await g.release()
    await g.wait(2000)
    expect(sent).toHaveBeenCalledOnce()
  })
})

it('reads the reply of another thread when you leave the one being read', async () => {
  vi.stubGlobal('Audio', FakeAudio)
  ;(speaker as unknown as { audio: null }).audio = null
  const g = await glasses({ settings: { readAloud: { ...readAloud, autoRead: true, autoReadScope: 'pinned' } } })
  const speech = vi.spyOn(g.demo(), 'speech').mockResolvedValue({ url: 'http://t3/reply.mp3', rate: 1 })
  vi.spyOn(g.demo(), 'latestReply').mockImplementation(async id => ({ id, role: 'assistant', text: `Reply of ${id}.`, streaming: false, createdAt: '' }) as never)
  await g.open('Release notes')
  await g.pick('Read latest reply')
  await change(g, 'd1', { status: 'running', activityRunStatus: 'running' })
  await change(g, 'd1', quiet)
  await g.wait(1000)
  expect(speech).toHaveBeenCalledTimes(1)
  await g.pick('Settle')
  await g.wait(3000)
  expect(speech).toHaveBeenCalledTimes(2)
  expect(speech.mock.calls[1][0]).toContain('Reply of d1')
})
