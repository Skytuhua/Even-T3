import * as sdk from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { glasses } from '../../test/glasses'
import { speaker } from '../audio/speaker'

/**
 * What goes wrong in the hand: a tap that starts the menu gesture or that the glasses report twice, a list that
 * changes while its menu is open, an answer given on another device while you speak, words too long for a line.
 * None of it may answer, confirm or lose something you did not mean.
 */

const T = sdk.OsEventTypeList
type Glasses = Awaited<ReturnType<typeof glasses>>

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }) })
afterEach(() => { speaker.stop(); vi.clearAllTimers(); vi.useRealTimers() })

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
const asks = { status: 'waiting', activityRunStatus: 'waiting', pendingRuntimeRequest: { kind: 'approval' }, updatedAt: '2026-12-22T10:00:02Z' }
const asking = (...questions: object[]) => ({ requests: [{ kind: 'question', requestId: 'r-d7', itemId: 'i', questions }] })
const question = (id: string, text: string, ...labels: string[]) => ({ id, header: '', question: text, options: labels.map(label => ({ label })) })

/** Opens the menu as the glasses report it: a tap, a hold, the menu covering the app, the touchpad let go. */
async function openMenu(g: Glasses) {
  g.now({ textEvent: {} } as never)
  await g.wait(400)
  g.now({ sysEvent: { eventType: T.LONG_PRESS_EVENT } } as never)
  await g.wait(50)
  await g.system(T.FOREGROUND_ENTER_EVENT)
  await g.release()
}
/** One tap that arrives twice. */
async function bounce(g: Glasses) {
  g.now({ textEvent: {} } as never)
  await g.wait(30)
  g.now({ textEvent: {} } as never)
  await g.wait(1500)
}

describe('a tap that turns out to open the menu', () => {
  /** The dashboard with one approval waiting, after the first of the two taps that allow it. */
  async function halfAllowed() {
    const g = await glasses()
    await change(g, 'd7', quiet, { requests: [] })
    await g.pick('Dashboard')
    await g.wait(1000)
    await g.tap()
    expect(g.text('status')).toBe('tap again: allow · swipe: cancel · menu: deny')
    const respond = vi.spyOn(g.demo(), 'respond')
    return { g, respond }
  }
  it('does not allow what you open the menu to deny, however long you take to pick', async () => {
    const { g, respond } = await halfAllowed()
    await openMenu(g)
    await g.wait(10_000)
    expect(respond).not.toHaveBeenCalled()
    await g.pick('Deny')
    expect(respond).toHaveBeenCalledExactlyOnceWith('d2', 'r-d2', { decision: 'decline' })
  })
  it('still allows on a second tap with nothing after it, once', async () => {
    const { g, respond } = await halfAllowed()
    await g.tap()
    expect(g.text('status')).toBe('Allowing…')
    await g.tap()
    await g.down()
    expect(respond).toHaveBeenCalledExactlyOnceWith('d2', 'r-d2', { decision: 'accept' })
  })
  it('runs no task and spends no reset credit', async () => {
    const g = await glasses()
    const [run, reset] = [vi.spyOn(g.demo(), 'runTask'), vi.spyOn(g.demo(), 'resetLimit')]
    await g.pick('Scheduled tasks')
    await g.tap()
    expect(g.text('status')).toContain('tap again')
    await openMenu(g)
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.wait(8000)
    await g.pick('Usage')
    await g.choose('Codex')
    await g.tap()
    await g.choose('alex')
    await g.tap()
    expect(g.text('status')).toMatch(/^tap again: spend 1 of 1 reset credits · swipe: cancel +\d of \d$/)
    await openMenu(g)
    await g.wait(8000)
    expect(run).not.toHaveBeenCalled()
    expect(reset).not.toHaveBeenCalled()
  })
  it('takes back the answer it chose, on an approval and on each kind of question', async () => {
    const g = await glasses()
    const respond = vi.spyOn(g.demo(), 'respond')
    await g.tap()
    const approval = g.screen()
    await openMenu(g)
    await g.wait(2000)
    expect(g.screen()).toBe(approval)
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.doubleTap()
    await g.doubleTap()

    await g.open('Pick a charting')
    const first = g.screen()
    await openMenu(g)
    await g.wait(2000)
    expect(g.screen()).toBe(first)
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.tap()
    const second = g.screen()
    expect(second).toContain('question 2 of 2')
    await openMenu(g) // on a checkbox
    await g.wait(2000)
    expect(g.screen()).toBe(second)
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.tap()
    await g.choose('Done')
    await openMenu(g)
    await g.wait(2000)
    expect(g.text('selected')).toContain('Done, 1 picked')
    expect(respond).not.toHaveBeenCalled()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.confirm()
    expect(respond).toHaveBeenCalledOnce()
  })
  it('gives you the menu of the list on a thread that asks something, where the tap opens the question first', async () => {
    const g = await glasses()
    const settle = vi.spyOn(g.demo(), 'settleThread')
    await openMenu(g)
    expect(g.text('prompt')).toContain('Run a command?')
    await g.pick('New thread')
    expect(g.screen()).toContain('Let go to start')
    await g.doubleTap()
    await openMenu(g)
    await g.pick('Dashboard')
    expect(g.text('head')).toContain('today')
    await g.doubleTap()
    await openMenu(g)
    await g.pick('Settle')
    expect(settle).toHaveBeenCalledExactlyOnceWith('d2')
    expect(g.text('status')).toContain('Settled')
  })
  it('records hands-free over a question as its answer, and over an approval to its thread', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('Something lighter')
    const text = vi.spyOn(g.demo(), 'sendText')
    await g.tap()
    await g.pick('Record hands-free')
    await g.speak()
    expect(g.text('status')).toMatch(/tap: send · double tap: pause +\d:\d\d$/)
    await g.tap()
    expect(text).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'd2' }), expect.stringContaining('Something lighter'))
    await g.doubleTap()
    await g.open('Pick a charting')
    await g.pick('Record hands-free')
    await g.speak()
    await g.tap()
    expect(g.text('head')).toContain('question 2 of 2')
  })
})

describe('a tap the glasses report twice', () => {
  it('opens what a thread asks, and does not answer it unread', async () => {
    const g = await glasses()
    const respond = vi.spyOn(g.demo(), 'respond')
    await g.tap()
    await g.doubleTap()
    expect(g.text('status')).toContain('tap: answer')
    await bounce(g)
    expect(g.text('selected')).toBe('Allow')
    expect(respond).not.toHaveBeenCalled()
  })
  it('answers one question, not the next one too', async () => {
    const g = await glasses()
    const respond = vi.spyOn(g.demo(), 'respond')
    await change(g, 'd7', {}, asking(question('a', 'Which name?', 'one', 'two'), question('b', 'Delete the old one?', 'Yes', 'No')))
    await g.open('Pick a charting')
    await g.wait(1000)
    await bounce(g)
    expect(g.text('prompt')).toBe('Delete the old one?')
    expect(respond).not.toHaveBeenCalled()
  })
})

describe('a menu that is open while things change', () => {
  it('acts on the thread on the card, not on one you opened from the menu before', async () => {
    const g = await glasses()
    const group = { id: 'g', name: 'Platform work' }
    await change(g, 'o1', { group })
    await change(g, 'o2', { group })
    const settle = vi.spyOn(g.demo(), 'settleThread')
    await g.choose('Release notes')
    const newThread = g.menuItem('New thread')
    await g.tap() // the tap of the gesture opens the thread first
    await newThread()
    await g.doubleTap()
    await g.choose('Platform work')
    await g.pick('Settle')
    expect(settle).not.toHaveBeenCalled()
    expect(g.text('status')).toBe('Swipe to a thread first.')
  })
  it('says so when its thread has left the list', async () => {
    const g = await glasses()
    const settle = vi.spyOn(g.demo(), 'settleThread')
    await g.choose('Release notes')
    const pick = g.menuItem('Settle')
    await g.system(T.FOREGROUND_ENTER_EVENT)
    const demo = g.demo() as unknown as { threads: Map<string, unknown>; publish(): void }
    demo.threads.delete('d3')
    demo.publish()
    await g.demo().poll()
    await g.wait(2000)
    await pick()
    expect(settle).not.toHaveBeenCalled()
    expect(g.text('status')).toBe('That thread has left the list.')
  })
  it('runs a task once from the menu, and a tap after it only asks', async () => {
    const g = await glasses()
    const run = vi.spyOn(g.demo(), 'runTask')
    await g.pick('Scheduled tasks')
    await openMenu(g)
    await g.pick('Run now')
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.confirm()
    expect(run).toHaveBeenCalledOnce()
    expect(g.text('status')).not.toContain('Starting')
  })
  it('does not run the task next to one that has gone', async () => {
    const g = await glasses()
    await g.pick('Scheduled tasks')
    const demo = g.demo() as unknown as { insights: { scheduled: Array<{ id: string }> }; refreshInsights(): void; changed(): void }
    const run = vi.spyOn(g.demo(), 'runTask')
    const pause = vi.spyOn(g.demo(), 'setTaskPaused')
    const items = [g.menuItem('Run now'), g.menuItem('Pause or resume')]
    await openMenu(g)
    demo.refreshInsights = () => {}
    demo.insights = { ...demo.insights, scheduled: demo.insights.scheduled.slice(1) }
    demo.changed()
    await g.wait(1500)
    for (const pick of items) {
      await pick()
      expect(g.text('status')).toMatch(/^That task is no longer there\./)
    }
    expect(run).not.toHaveBeenCalled()
    expect(pause).not.toHaveBeenCalled()
  })
  it('opens the thread it names, also when another alert came since or the alert is over', async () => {
    for (const later of [400, 20_000]) {
      const g = await glasses()
      await g.pick('Usage')
      await change(g, 'd3', asks)
      await g.wait(500)
      const name = g.menu().find(m => m!.startsWith('Open:'))!
      expect(name).toContain('Release notes')
      const open = g.menuItem(name)
      await g.system(T.FOREGROUND_ENTER_EVENT)
      await change(g, 'd4', asks)
      await g.wait(later)
      await open()
      expect(g.text('head')).toContain('Release notes')
    }
  })
  it('says so when the thread it names is gone', async () => {
    const g = await glasses()
    await g.pick('Usage')
    await change(g, 'd3', asks)
    await g.wait(500)
    const open = g.menuItem(g.menu().find(m => m!.startsWith('Open:'))!)
    const demo = g.demo() as unknown as { threads: Map<string, unknown>; publish(): void }
    demo.threads.delete('d3')
    demo.publish()
    await g.demo().poll()
    await open()
    expect(g.text('status')).toMatch(/^That thread is no longer there\./)
  })
  it('does not draw the page again on every swipe while an alert shows, or past a paused task', async () => {
    const g = await glasses()
    await g.wait(2000)
    await change(g, 'd3', asks)
    await g.wait(500)
    const drawn = vi.spyOn(g.bridge, 'rebuildPageContainer')
    for (let i = 0; i < 5; i++) await g.down()
    expect(drawn).not.toHaveBeenCalled()
    await g.pick('Scheduled tasks')
    await g.demo().setTaskPaused('k2', true)
    await g.wait(1000)
    drawn.mockClear()
    for (let i = 0; i < 6; i++) await g.down()
    expect(drawn).not.toHaveBeenCalled()
  })
})

describe('what you are saying', () => {
  it('goes on after a notification, even if the glasses report its end twice', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    const sent = vi.spyOn(g.demo(), 'sendVoice')
    await g.choose('Release notes')
    await g.press()
    await g.speak()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    await g.press()
    await g.system(T.FOREGROUND_ENTER_EVENT)
    expect(g.text('status')).toMatch(/^● REC/)
    await g.speak()
    await g.release()
    expect(sent).toHaveBeenCalledOnce()
  })
  it('pauses for a notification, also when the end of a menu before it was never reported', async () => {
    const g = await glasses()
    await g.choose('Release notes')
    await g.tap()
    await g.system(T.FOREGROUND_ENTER_EVENT)
    await g.wait(2000)
    await g.press()
    await g.speak()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    expect(g.text('status')).toMatch(/^Paused/)
  })
  it('is kept when a slow menu gesture followed a paused recording', async () => {
    const g = await glasses({ settings: { sendDelay: 0, reviewBeforeSend: true } })
    await g.open('Release notes')
    await g.press()
    await g.speak()
    await g.release()
    expect(g.text('status')).toMatch(/^tap: send · double tap: discard · hold: add more/)
    await g.press()
    // The menu after all: the hold came late after a tap the recording took no notice of.
    g.now({ sysEvent: { eventType: T.FOREGROUND_ENTER_EVENT } } as never)
    await g.wait(400)
    expect(g.text('status')).toMatch(/REC|tap: send/)
  })
  it('is not lost to Settle in the menu of its thread', async () => {
    const g = await glasses()
    const settle = vi.spyOn(g.demo(), 'settleThread')
    await g.open('Release notes')
    await g.press()
    await g.speak()
    await g.system(T.FOREGROUND_EXIT_EVENT)
    await g.system(T.FOREGROUND_ENTER_EVENT)
    await g.pick('Settle')
    expect(settle).not.toHaveBeenCalled()
    expect(g.text('status')).toBe('Send or discard the recording first.')
    await g.wait(4000)
    expect(g.text('status')).toMatch(/^Paused · tap: send · swipe: discard · hold: add more +\d:\d\d$/)
  })
  it('stays an answer while it is written down: a thread tapped on the phone waits', async () => {
    const g = await glasses()
    let written: (text: string) => void = () => {}
    vi.spyOn(g.demo(), 'transcribe').mockImplementation(() => new Promise(resolve => { written = resolve }))
    const respond = vi.spyOn(g.demo(), 'respond')
    await change(g, 'd7', {}, asking(question('a', 'Which?', 'x')))
    await g.choose('Pick a charting')
    await g.press()
    await g.speak()
    await g.release()
    expect(g.text('status')).toContain('Writing down your words')
    expect(await g.fleet.openOnGlasses('demo', 'd3')).toBe('busy')
    written('The second one')
    await g.wait(1000)
    expect(respond).toHaveBeenCalledExactlyOnceWith('d7', 'r-d7', { answers: { a: 'The second one' } })
  })
  it('does not become a message by itself when the question is answered elsewhere', async () => {
    for (const next of ['tap', 'doubleTap'] as const) {
      const g = await glasses({ settings: { sendDelay: 0 } })
      const sent = vi.spyOn(g.demo(), 'sendVoice')
      await g.choose('Pick a charting')
      await g.press()
      await g.speak()
      await change(g, 'd7', quiet, { requests: [] })
      await g.wait(1000)
      expect(g.text('status')).toBe('Answered elsewhere · tap: send anyway · double tap: discard')
      await g.release()
      await g.wait(5000)
      expect(sent).not.toHaveBeenCalled()
      await g[next]()
      expect(sent).toHaveBeenCalledTimes(next === 'tap' ? 1 : 0)
      expect(g.text('status')).not.toContain('Answered elsewhere')
    }
  })
  it('says that nothing was sent when that happens as it is written down', async () => {
    const g = await glasses()
    let written: (text: string) => void = () => {}
    vi.spyOn(g.demo(), 'transcribe').mockImplementation(() => new Promise(resolve => { written = resolve }))
    const sent = [vi.spyOn(g.demo(), 'respond'), vi.spyOn(g.demo(), 'sendText'), vi.spyOn(g.demo(), 'sendVoice')]
    await g.choose('Pick a charting')
    await g.press()
    await g.speak()
    await g.release()
    await change(g, 'd7', quiet, { requests: [] })
    written('The second one')
    await g.wait(500)
    expect(g.text('status')).toBe('Answered somewhere else. Yours was not sent.')
    for (const send of sent) expect(send).not.toHaveBeenCalled()
  })
  it('has to wait for the last message, and is told so', async () => {
    const g = await glasses({ settings: { sendDelay: 0 } })
    let arrived: () => void = () => {}
    const send = vi.spyOn(g.demo(), 'sendVoice').mockImplementation(() => new Promise<void>(resolve => { arrived = resolve }) as never)
    await g.choose('Release notes')
    await g.press()
    await g.speak()
    await g.release()
    await g.doubleTap()
    await g.choose('Why did CI')
    await g.press()
    expect(g.text('head')).toContain('Why did CI')
    expect(g.text('status')).toBe('Still sending the last one. Then hold again.')
    await g.release()
    arrived()
    await g.wait(4000)
    await g.press()
    expect(g.text('status')).toMatch(/^● REC/)
    expect(send).toHaveBeenCalledOnce()
  })
})

describe('an answer on its way', () => {
  it('lets you go on: its result finds you where you are', async () => {
    const g = await glasses()
    let arrived: () => void = () => {}
    vi.spyOn(g.demo(), 'respond').mockImplementation(() => new Promise<void>(resolve => { arrived = resolve }) as never)
    await g.tap()
    await g.confirm()
    expect(g.text('status')).toContain('Sending…')
    await g.down()
    expect(g.text('selected')).toBe('Allow')
    await g.doubleTap()
    expect(g.text('selected')).toContain('Pick a charting')
    arrived()
    await g.wait(300)
    expect(g.text('status')).toBe('Answer sent: Migrate billing to v2 API')
    expect(g.text('selected')).toContain('Pick a charting')
  })
  it('says which thread refused it', async () => {
    const g = await glasses()
    let refuse: (why: Error) => void = () => {}
    vi.spyOn(g.demo(), 'respond').mockImplementation(() => new Promise((_, reject) => { refuse = reject }))
    await g.tap()
    await g.confirm()
    await g.doubleTap()
    refuse(new Error('Not connected'))
    await g.wait(300)
    expect(g.text('status')).toBe('Migrate billing to v2 API: Not connected')
  })
})

describe('words too long for their place', () => {
  const long = 'Please describe in your own words how the migration should treat invoices that have no currency yet. '
  it('asks for a spoken answer when a question has none to choose from, whatever its length', async () => {
    for (const text of ['What should I call it?', long.repeat(4).slice(0, 370), long.repeat(8)]) {
      const g = await glasses()
      const respond = vi.spyOn(g.demo(), 'respond')
      vi.spyOn(g.demo(), 'transcribe').mockResolvedValue('Ledger')
      await change(g, 'd7', {}, asking(question('a', text)))
      await g.open('Pick a charting')
      await g.wait(1000)
      expect(g.flaws()).toEqual([])
      expect(g.text('selected')).toBe('Hold and say your answer')
      expect(g.text('status')).toMatch(/^hold: say it · (double tap: thread$|swipe: read all)/)
      await g.confirm()
      expect(g.text('status')).toMatch(/^Hold, and say your answer\./)
      expect(respond).not.toHaveBeenCalled()
      await g.press()
      await g.speak()
      expect(g.flaws()).toEqual([])
      await g.release()
      await g.wait(1000)
      expect(respond).toHaveBeenCalledExactlyOnceWith('d7', 'r-d7', { answers: { a: 'Ledger' } })
    }
  })
  it('shows all of a long answer on the card', async () => {
    const g = await glasses()
    const labels = ['Keep the current PostgreSQL cluster and add a read replica for reports', 'Keep the current PostgreSQL cluster and add a second primary for reports']
    await change(g, 'd7', {}, asking(question('a', 'How?', ...labels)))
    await g.open('Pick a charting')
    for (const label of labels) {
      expect(`${g.text('selected')} ${g.text('body')}`).toBe(label)
      expect(g.flaws()).toEqual([])
      await g.down()
    }
  })
  it('has all answers to read under the question when they do not fit either', async () => {
    const g = await glasses()
    await change(g, 'd7', {}, asking(question('a', 'How?', long.repeat(4).trim(), `${long.repeat(3)}The end`)))
    await g.open('Pick a charting')
    expect(g.text('status')).toContain('swipe up: read all')
    await g.up()
    await g.tap()
    expect(g.text('body')).toMatch(/^How\?\n\n• Please describe/)
    for (let i = 0; i < 40; i++) await g.down()
    expect(g.text('body')).toMatch(/The end$/)
    expect(g.flaws()).toEqual([])
  })
  it('says in full what Done does on a question with more to come', async () => {
    const g = await glasses()
    await change(g, 'd7', {}, asking({ ...question('a', 'Which ones?', 'x', 'y'), multiSelect: true }, question('b', 'Sure?', 'Yes', 'No')))
    await g.open('Pick a charting')
    await g.choose('Done')
    expect(g.text('status')).toMatch(/^tap: next question · hold: say it · double tap: thread +3 of 3$/)
  })
  it('keeps the title of a thread readable beside a computer with a very long name', async () => {
    const g = await glasses()
    const machine = { ...g.fleet.state.machines[0], id: 'desk', label: 'desk' }
    g.fleet.state = { ...g.fleet.state, machines: [...g.fleet.state.machines, machine], threads: g.fleet.state.threads.map(t => ({ ...t, machineLabel: 'WORKSHOP-WINDOWS-WORKSTATION-IN-THE-CORNER-02' })) }
    for (let i = 0; i < 4; i++) {
      await g.down()
      expect(g.flaws()).toEqual([])
      expect(g.text('selected')).toMatch(/^\S+ \S+/)
    }
  })
})
