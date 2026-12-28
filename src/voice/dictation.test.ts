import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDeepgram } from '../../test/fakeDeepgram'
import { Dictation } from './dictation'

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const chunk = () => new Uint8Array(3200).fill(1)

async function setup(key = 'good-key') {
  const deepgram = fakeDeepgram()
  const data = new Map<string, string>()
  const store = { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => void data.set(k, v), remove: async (k: string) => void data.delete(k) }
  const settings = { liveVoice: true, voiceLanguage: 'en' }
  const dictation = new Dictation(deepgram.net, store, () => settings)
  await dictation.init()
  if (key) await dictation.setKey(key)
  return { ...deepgram, data, store, settings, dictation }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('the Deepgram key', () => {
  it('is kept on the phone, shown only by its end, and forgotten when cleared', async () => {
    const { dictation, data, net, store, settings } = await setup('')
    expect(dictation.ready).toBe(false)
    await dictation.setKey('  good-key \n')
    expect(dictation.ready).toBe(true)
    expect(dictation.keyEnd).toBe('-key')
    const again = new Dictation(net, store, () => settings)
    await again.init()
    expect(again.hasKey).toBe(true)
    await again.setKey('')
    expect(again.hasKey).toBe(false)
    expect(data.size).toBe(0)
  })

  it('is not used while live words are turned off', async () => {
    const { dictation, settings } = await setup()
    settings.liveVoice = false
    expect(dictation.ready).toBe(false)
  })

  it('can be tested: works live, works only afterwards, or is refused', async () => {
    const { dictation, state } = await setup()
    const test = async (key?: string) => { const result = dictation.test(key); await wait(2000); return result }
    expect(await test()).toEqual({ ok: true, live: true })
    state.refuse = true
    expect(await test()).toEqual({ ok: true, live: false })
    expect(await test('wrong')).toEqual({ ok: false, message: expect.stringContaining('refused the key') })
    expect(dictation.problem).toBeNull() // it was not the key in use
    state.status = 402
    expect(await test()).toEqual({ ok: false, message: expect.stringContaining('out of credit') })
    expect(dictation.ready).toBe(false)
    state.status = 200
    await test()
    expect(dictation.ready).toBe(true)
  })

  it('stops being used once refused, until another is set', async () => {
    const { dictation, state } = await setup()
    const changed = vi.fn()
    const off = dictation.onChange(changed)
    state.status = 401
    await expect(dictation.transcribe(chunk(), [])).resolves.toBeNull()
    expect(dictation.ready).toBe(false)
    expect(changed).toHaveBeenCalledOnce()
    off()
    await dictation.setKey('another')
    expect(dictation.ready).toBe(true)
    expect(changed).toHaveBeenCalledOnce()
  })

  it('stays in use after a passing problem', async () => {
    const { dictation, state } = await setup()
    state.status = 500
    await expect(dictation.transcribe(chunk(), [])).resolves.toBeNull()
    expect(dictation.ready).toBe(true)
  })
})

describe('the words of a voice message', () => {
  it('go on after a pause, over a new connection', async () => {
    const { dictation, sockets, say } = await setup()
    say('add a test', 'for the login page')
    const words = dictation.listen([], () => {})
    words.begin(); words.begin()
    await wait(50)
    words.push(chunk())
    words.end()
    words.push(chunk()) // the microphone is off: not part of it
    await wait(60_000)
    words.begin()
    await wait(50)
    words.push(chunk())
    expect(words.text).toBe('add a test for the login page')
    const all = words.words(6400)
    await wait(1000)
    expect(await all).toBe('add a test for the login page')
    expect(sockets).toHaveLength(2)
  })

  it('are not trusted when some audio was missed or a connection was lost', async () => {
    const { dictation, sockets } = await setup()
    const missed = dictation.listen([], () => {})
    missed.begin()
    await wait(50)
    missed.push(chunk())
    expect(await missed.words(6400)).toBeNull()
    const lost = dictation.listen([], () => {})
    lost.begin()
    await wait(50)
    lost.push(chunk())
    sockets[1].drop()
    expect(await lost.words(3200)).toBeNull()
  })

  it('leave no connection behind when nothing was said, or when cancelled', async () => {
    const { dictation, sockets } = await setup()
    const words = dictation.listen([], () => {})
    words.begin()
    words.end()
    words.begin()
    words.push(chunk())
    words.cancel()
    await wait(1000)
    expect(sockets.map(s => s.readyState)).toEqual([3, 3])
    expect(words.text).toBe('')
  })
})
