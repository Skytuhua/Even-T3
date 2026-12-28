import * as sdk from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { glasses } from '../../test/glasses'
import { speaker } from '../audio/speaker'
import { usePen } from './heading'

/**
 * Hundreds of gestures in no sensible order, while threads change on other devices, calls take long or fail,
 * taps arrive twice and notifications cover the screen. Whatever happens, every screen is drawn within the
 * limits, nothing is allowed that was not on the display, and the glasses never get stuck.
 * The runs are the same each time. For more of them: GESTURE_RUNS=300 npx vitest run src/glasses/anything.test.ts
 */
const RUNS = Number(process.env.GESTURE_RUNS) || 12
const GESTURES = 220

const T = sdk.OsEventTypeList
type Glasses = Awaited<ReturnType<typeof glasses>>
type Call = (...args: unknown[]) => Promise<unknown>
type Request = { requestId: string; detail?: string }

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }) })
afterEach(() => {
  usePen(null)
  speaker.stop()
  vi.clearAllTimers()
  vi.useRealTimers()
})

function dice(seed: number) {
  let x = seed * 7919
  return (sides: number) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor(x / 65536) % sides }
}

async function change(g: Glasses, id: string, waiting: boolean, requests: object[]) {
  const demo = g.demo() as unknown as { threads: Map<string, { shell: object; requests?: object[] }>; publish(): void; emit(id: string): void }
  const t = demo.threads.get(id)!
  const status = waiting ? 'waiting' : 'completed'
  t.shell = { ...t.shell, status, activityRunStatus: status, pendingRuntimeRequest: waiting ? { kind: 'approval' } : null }
  t.requests = requests
  demo.publish()
  demo.emit(id)
  await g.demo().poll()
}

const seeds = Array.from({ length: RUNS }, (_, i) => i + 1)
it.each(seeds)('survives anything you do: run %i', async seed => {
  const roll = dice(seed)
  const g = await glasses({ settings: { reviewBeforeSend: seed % 3 === 0, sendDelay: seed % 4 } })
  const demo = g.demo() as unknown as Record<string, Call>
  const commands = new Map([['r-d2', 'pnpm db:migrate']])
  const steps: string[] = []
  /** What was on the display when you last tapped or opened the menu, and when. A tap counts a moment later. */
  let looks: { at: number; screen: string }[] = []
  let made = 0
  const wrong: string[] = []

  for (const name of ['respond', 'settleThread', 'sendVoice', 'sendText']) {
    const real = demo[name].bind(g.demo())
    demo[name] = async (...args) => {
      const [, requestId, response] = args as [string, string, { decision?: string }]
      const command = commands.get(requestId)
      if (name === 'respond' && command && response.decision !== 'decline' && !looks.some(l => l.screen.includes(command))) wrong.push(`allowed ${command} after ${steps.slice(-5)}, seeing:\n${looks.at(-1)?.screen}`)
      if (roll(2)) await new Promise(resolve => setTimeout(resolve, roll(8000)))
      if (roll(6) === 0) throw new Error('No connection')
      return real(...args)
    }
  }
  const look = () => { looks = [...looks.filter(l => l.at > Date.now() - 1000), { at: Date.now(), screen: g.screen() }] }
  const touch = (eventType?: number) => g.now((eventType === undefined ? { textEvent: {} } : { sysEvent: { eventType } }) as never)
  const thread = () => `d${1 + roll(7)}`
  const approval = (): Request => {
    const requestId = `n${++made}`
    const command = `run-${requestId}!`
    commands.set(requestId, command)
    return { kind: 'approval', requestId, itemId: 'i', what: 'Run a command?', detail: roll(2) ? command : `${'rm -rf build '.repeat(3)}${command}`,
      options: [{ decision: 'accept', label: 'Allow' }, { decision: 'decline', label: 'Deny' }] } as Request
  }
  const question = (): Request => ({ kind: 'question', requestId: `n${++made}`, itemId: 'i', questions: Array.from({ length: 1 + roll(3) }, (_, q) => ({
    id: `q${q}`, header: '', question: 'Which one? '.repeat(1 + roll(20)), multiSelect: roll(3) === 0,
    options: Array.from({ length: roll(5) }, (_, o) => ({ label: `Option ${o}${' word'.repeat(roll(20))}` })),
  })) } as Request)

  const things: Record<string, () => Promise<unknown>> = {
    down: g.down,
    'down again': g.down,
    up: g.up,
    tap: async () => { look(); await g.tap() },
    'tap again': async () => { look(); await g.tap() },
    'a tap reported twice': async () => { look(); touch(); await g.wait(40); touch(); await g.wait(roll(900)) },
    'double tap': g.doubleTap,
    talk: async () => { await g.press(); if (roll(4)) await g.speak(); await g.speak(); await g.release() },
    async menu() {
      look()
      touch()
      await g.wait(200 + roll(400))
      touch(T.LONG_PRESS_EVENT)
      await g.wait(50)
      await g.system(T.FOREGROUND_ENTER_EVENT)
      await g.release()
      look()
      const items = g.menu()
      if (items.length && roll(4)) {
        const pick = g.menuItem(items[roll(items.length)]!)
        if (roll(2)) await change(g, thread(), Boolean(roll(2)), roll(2) ? [approval()] : [])
        await pick()
      }
      await g.system(T.FOREGROUND_EXIT_EVENT)
    },
    async notification() { await g.system(T.FOREGROUND_EXIT_EVENT); await g.system(T.FOREGROUND_ENTER_EVENT) },
    'answered elsewhere': () => change(g, thread(), false, []),
    'a new approval': () => change(g, thread(), true, [approval()]),
    'a new question': () => change(g, thread(), true, [question()]),
    wait: () => g.wait(roll(12_000)),
  }
  const names = Object.keys(things)
  for (let i = 0; i < GESTURES; i++) {
    const name = names[roll(names.length)]
    steps.push(name)
    await things[name]()
    expect(g.flaws(), `${steps.slice(-6)}\n${g.screen()}`).toEqual([])
    expect(wrong).toEqual([])
  }

  // Left alone, everything on its way arrives, fails or is given up.
  await g.wait(200_000)
  expect(g.text('status')).not.toMatch(/Sending|Allowing|Opening the mic|REC/)
  // And it still works: a recording that waits is sent, then back to the list, and through its threads.
  await g.system(T.FOREGROUND_ENTER_EVENT)
  if (g.text('status').includes('tap: send')) await g.confirm()
  await g.wait(20_000)
  // One that did not go out is kept until you say so.
  while (g.text('status').includes('swipe: try again')) { await g.down(); await g.wait(20_000) }
  for (let i = 0; i < 8; i++) { await g.doubleTap(); await g.wait(1500) }
  if (g.menu().includes('Threads')) await g.pick('Threads')
  await g.wait(9000)
  const cards = new Set<string>()
  for (let i = 0; i < 12; i++) { cards.add(g.text('selected')); await g.down() }
  expect(cards.size, g.screen()).toBeGreaterThan(2)
})
