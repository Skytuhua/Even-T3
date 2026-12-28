import * as sdk from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Fleet, FleetState } from '../fleet'
import { APP_NAME } from '../name'
import { DEFAULT_SETTINGS } from '../settings'
import { GlassesController } from './controller'

/** What the glasses show before there are threads to show, and when they take no page at all. */

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks() })

const machine = (label: string) => ({ id: label, label, host: label, off: false, link: 'retrying', error: 'No answer from this computer.', canOperate: true, threadCount: 0 })

async function start(state: object, takes = true) {
  let shown = ''
  const show = (page: { textObject?: { content?: string }[] }) => { shown = (page.textObject ?? []).map(t => t.content ?? '').join('\n') }
  const bridge = {
    onEvenHubEvent: () => () => {},
    createStartUpPageContainer: async (page: object) => { show(page); return takes ? 0 : 1 },
    rebuildPageContainer: async (page: object) => { show(page); return takes },
    textContainerUpgrade: async () => true, updateImageRawData: async () => 0, shutDownPageContainer: async () => true, audioControl: async () => true,
  }
  const fleet = {
    state: { phase: 'ready', machines: [], threads: [], others: [], settings: DEFAULT_SETTINGS, ...state } as unknown as FleetState,
    subscribe: () => () => {}, setOpenHandler: () => {}, dictation: { onChange: () => () => {} }, machine: () => undefined,
  }
  const store = { get: async () => null, set: async () => {}, remove: async () => {} }
  await new GlassesController(sdk, bridge as never, fleet as unknown as Fleet, store).start()
  return shown
}

it('shows its name while it connects', async () => {
  expect(await start({ phase: 'loading' })).toMatch(new RegExp(`${APP_NAME}[^]*Connecting…`))
})

it('names the computer it cannot reach, and says why', async () => {
  const shown = await start({ machines: [machine('desk')] })
  expect(shown).toContain(APP_NAME)
  expect(shown).toContain('Can\'t reach desk.')
  expect(shown).toContain('No answer from this computer.')
  expect(await start({ machines: [machine('desk'), machine('laptop')] })).toContain('Can\'t reach your machines.')
})

it('reports glasses that take no page', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  await start({ phase: 'loading' }, false)
  expect(error).toHaveBeenCalledWith('[t3-code-glasses] could not create the glasses page', 1)
})

it('asks less and less often while there are no glasses, and draws when they are there', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const asked: number[] = []
  let takes = false
  let touch: (event: object) => void = () => {}
  const began = Date.now()
  const bridge = {
    onEvenHubEvent: (handler: typeof touch) => { touch = handler; return () => {} },
    createStartUpPageContainer: async () => { asked.push(Date.now() - began); return takes ? 0 : 1 },
    rebuildPageContainer: async () => takes, textContainerUpgrade: async () => true, updateImageRawData: async () => 0,
    shutDownPageContainer: async () => true, audioControl: async () => true,
  }
  const fleet = {
    state: { phase: 'ready', machines: [], threads: [], others: [], settings: DEFAULT_SETTINGS } as unknown as FleetState,
    subscribe: () => () => {}, setOpenHandler: () => {}, dictation: { onChange: () => () => {} }, machine: () => undefined, startDemo: async () => {},
  }
  const store = { get: async () => null, set: async () => {}, remove: async () => {} }
  await new GlassesController(sdk, bridge as never, fleet as unknown as Fleet, store).start()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(asked.length).toBeLessThan(10)
  expect(asked[1]).toBeLessThanOrEqual(2000)
  takes = true
  const before = asked.length
  touch({ sysEvent: { eventType: sdk.OsEventTypeList.FOREGROUND_ENTER_EVENT } })
  await vi.advanceTimersByTimeAsync(1100)
  expect(asked.length).toBe(before + 1)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(asked.length).toBe(before + 1)
})
