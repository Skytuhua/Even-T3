import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Recorder } from './recorder'

const fakeBridge = () => {
  const calls: boolean[] = []
  return { calls, bridge: { audioControl: vi.fn(async (open: boolean) => { calls.push(open); return true }) } as never }
}
const chunk = (n: number) => new Uint8Array(n).fill(1)

describe('Recorder pause/resume', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('keeps audio across a pause and appends after resume', async () => {
    const { bridge, calls } = fakeBridge()
    const r = new Recorder(bridge, () => {})
    await r.start(0 as never)
    r.push(chunk(100))
    vi.advanceTimersByTime(2000)
    expect(await r.pause()).toBe(true)
    expect(r.paused).toBe(true)
    r.push(chunk(999)) // ignored while paused: the mic is off
    vi.advanceTimersByTime(10_000) // time spent reading notifications does not count
    expect(r.elapsedMs).toBe(2000)
    await r.start(0 as never)
    expect(r.recording).toBe(true)
    r.push(chunk(50))
    vi.advanceTimersByTime(1000)
    expect(r.elapsedMs).toBe(3000)
    const out = await r.release()
    expect(out?.pcm.byteLength).toBe(150)
    expect(calls).toEqual([true, false, true, false])
    expect(r.busy).toBe(false)
  })

  it('can send straight from paused without reopening the mic', async () => {
    const { bridge, calls } = fakeBridge()
    const r = new Recorder(bridge, () => {})
    await r.start(0 as never)
    r.push(chunk(64))
    await r.pause()
    const out = await r.release()
    expect(out?.pcm.byteLength).toBe(64)
    expect(calls).toEqual([true, false])
  })

  it('cancel throws the recording away', async () => {
    const { bridge } = fakeBridge()
    const r = new Recorder(bridge, () => {})
    await r.start(0 as never)
    r.push(chunk(64))
    await r.pause()
    await r.cancel()
    expect(r.busy).toBe(false)
    expect(await r.release()).toBeNull()
  })

  it('a pause before anything was captured just stops', async () => {
    const { bridge } = fakeBridge()
    const r = new Recorder(bridge, () => {})
    await r.start(0 as never)
    await r.pause()
    expect(r.paused).toBe(true)
    expect((await r.release())?.pcm.byteLength).toBe(0)
  })
})

describe('Recorder length limit', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('stops at the length set when the recording starts, not counting pauses', async () => {
    const onLimit = vi.fn()
    let max = 60_000
    const r = new Recorder(fakeBridge().bridge, onLimit, () => max)
    max = 120_000
    await r.start(0 as never)
    r.push(chunk(64))
    vi.advanceTimersByTime(100_000)
    await r.pause()
    vi.advanceTimersByTime(60_000)
    await r.start(0 as never)
    vi.advanceTimersByTime(19_999)
    expect(onLimit).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onLimit).toHaveBeenCalledOnce()
  })

  it('stops on the amount of audio too, when timers run late', async () => {
    const onLimit = vi.fn()
    const r = new Recorder(fakeBridge().bridge, onLimit, () => 2000)
    await r.start(0 as never)
    r.push(chunk(63_999))
    expect(onLimit).not.toHaveBeenCalled()
    r.push(chunk(1))
    expect(onLimit).toHaveBeenCalled()
  })
})

describe('a slow microphone', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  /** Each switch takes a while to come through, as over Bluetooth. */
  const slow = (onMs: number, offMs: number) => {
    const state = { on: false }
    const bridge = { audioControl: vi.fn((open: boolean) => new Promise<boolean>(resolve => setTimeout(() => { state.on = open; resolve(true) }, open ? onMs : offMs))) }
    return { state, recorder: new Recorder(bridge as never, () => {}) }
  }

  it('stays on for a second hold when the first was called off as it opened', async () => {
    const { state, recorder } = slow(600, 600)
    const first = recorder.start(0 as never)
    await vi.advanceTimersByTimeAsync(100)
    await recorder.cancel()
    await vi.advanceTimersByTimeAsync(400)
    const second = recorder.start(0 as never)
    await vi.advanceTimersByTimeAsync(3000)
    expect([await first, await second]).toEqual([false, true])
    expect(recorder.recording).toBe(true)
    expect(state.on).toBe(true)
  })

  it('is turned off when nothing wants it any more', async () => {
    const { state, recorder } = slow(600, 100)
    const start = recorder.start(0 as never)
    await vi.advanceTimersByTimeAsync(100)
    await recorder.cancel()
    await vi.advanceTimersByTimeAsync(2000)
    expect(await start).toBe(false)
    expect(state.on).toBe(false)
  })

  it.each(['release', 'pause'] as const)('keeps the last words, which arrive while it is being turned off: %s', async how => {
    const { recorder } = slow(0, 200)
    const start = recorder.start(0 as never)
    await vi.advanceTimersByTimeAsync(1)
    await start
    expect(recorder.push(chunk(3200))).toBe(true)
    const stop = how === 'release' ? recorder.release() : recorder.pause()
    expect(recorder.push(chunk(3200))).toBe(true)
    await vi.advanceTimersByTimeAsync(300)
    const out = await stop
    expect(how === 'release' ? (out as { pcm: Uint8Array }).pcm.byteLength : recorder.captured().byteLength).toBe(6400)
    expect(recorder.push(chunk(3200))).toBe(false)
  })
})
