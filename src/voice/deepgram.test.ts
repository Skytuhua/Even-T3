import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDeepgram } from '../../test/fakeDeepgram'
import { DeepgramStream, joinWords, transcribeRecording } from './deepgram'

const options = { key: 'good-key', language: 'en', terms: ['Tailscale', 'T3 Code'] }
const chunk = (n = 1) => new Uint8Array(3200).fill(n)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('live speech at Deepgram', () => {
  it('asks for the right model and sound, keeps the audio out of training, and never puts the key in the address', () => {
    const { net, sockets } = fakeDeepgram()
    new DeepgramStream(net, options, () => {}).cancel()
    const url = new URL(sockets[0].url)
    expect(url.origin + url.pathname).toBe('wss://api.deepgram.com/v1/listen')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      model: 'nova-3', language: 'en', encoding: 'linear16', sample_rate: '16000', channels: '1', interim_results: 'true', mip_opt_out: 'true', redact_usage: 'true',
    })
    expect(url.searchParams.getAll('keyterm')).toEqual(['Tailscale', 'T3 Code'])
    expect(sockets[0].url).not.toContain('good-key')
    expect(sockets[0].protocols).toEqual(['token', 'good-key'])
  })

  it('keeps what is said while it connects, and sends it first and in order', async () => {
    const { net, sockets } = fakeDeepgram({ openMs: 500 })
    const stream = new DeepgramStream(net, options, () => {})
    stream.push(chunk(1)); stream.push(chunk(2))
    expect(sockets[0].audio).toHaveLength(0)
    await wait(500)
    stream.push(chunk(3))
    expect(sockets[0].audio.map(a => a[0])).toEqual([1, 2, 3])
    expect(stream.bytes).toBe(9600)
  })

  it('shows the words as they come, then gives all of them once it ends', async () => {
    const { net, say } = fakeDeepgram()
    say('run the', 'tests again')
    const seen: string[] = []
    const stream: DeepgramStream = new DeepgramStream(net, options, () => seen.push(stream.text))
    await wait(20)
    stream.push(chunk())
    stream.push(chunk())
    expect(seen).toEqual(['run the', 'run the', 'run the tests again'])
    stream.end()
    await wait(1000)
    await expect(stream.done).resolves.toBe('run the tests again')
  })

  it('can be let go before the connection is open', async () => {
    const { net, say } = fakeDeepgram({ openMs: 300 })
    say('yes')
    const stream = new DeepgramStream(net, options, () => {})
    stream.push(chunk())
    stream.end()
    await wait(1000)
    await expect(stream.done).resolves.toBe('yes')
  })

  it('fails when the connection is refused, drops, never opens or never finishes', async () => {
    const refused = fakeDeepgram()
    refused.state.refuse = true
    const a = new DeepgramStream(refused.net, options, () => {})
    await wait(50)
    await expect(a.done).rejects.toThrow('connection')

    const dropped = fakeDeepgram()
    const b = new DeepgramStream(dropped.net, options, () => {})
    await wait(50)
    b.push(chunk()); b.end()
    dropped.sockets[0].drop()
    await expect(b.done).rejects.toThrow('lost')

    const slow = new DeepgramStream(fakeDeepgram({ openMs: 60_000 }).net, options, () => {})
    await wait(8000)
    await expect(slow.done).rejects.toThrow('did not answer')

    const stuck = fakeDeepgram()
    stuck.state.silent = true
    const d = new DeepgramStream(stuck.net, options, () => {})
    await wait(50)
    d.end()
    await wait(6000)
    await expect(d.done).rejects.toThrow('did not finish')
    expect(stuck.sockets[0].readyState).toBe(3)
  })

  it('ignores messages it does not know', async () => {
    const { net, sockets } = fakeDeepgram()
    const stream = new DeepgramStream(net, options, () => {})
    await wait(20)
    for (const data of ['not json', '{"type":"SpeechStarted"}', '{"type":"Results"}']) sockets[0].onmessage!({ data })
    expect(stream.text).toBe('')
    stream.end()
    await wait(1000)
    await expect(stream.done).resolves.toBe('')
  })
})

describe('a whole recording at Deepgram', () => {
  it('sends a WAV with the key in a header', async () => {
    const { net, fetch } = fakeDeepgram()
    await expect(transcribeRecording(net, options, chunk())).resolves.toBe('words from the recording')
    const [url, init] = fetch.mock.calls[0]
    expect(url).toMatch(/^https:\/\/api\.deepgram\.com\/v1\/listen\?/)
    expect(url).toContain('mip_opt_out=true')
    expect(url).toContain('redact_usage=true')
    expect(url).not.toContain('good-key')
    expect(init.headers).toEqual({ authorization: 'Token good-key', 'content-type': 'audio/wav' })
    expect(new TextDecoder().decode((init.body as unknown as Uint8Array).slice(0, 4))).toBe('RIFF')
  })

  it.each([[401, 'key'], [403, 'key'], [402, 'credit'], [429, 'busy'], [500, 'failed']])('says what a %i means', async (status, reason) => {
    const { net, state } = fakeDeepgram()
    state.status = status
    await expect(transcribeRecording(net, options, chunk())).rejects.toMatchObject({ reason })
  })

  it('gives up on an answer that never comes, or makes no sense', async () => {
    const never = transcribeRecording({ fetch: () => new Promise<Response>(() => {}) }, options, chunk())
    const failed = expect(never).rejects.toThrow('did not answer')
    await wait(13_000)
    await failed
    await expect(transcribeRecording({ fetch: async () => new Response('{}') }, options, chunk())).rejects.toThrow('no words')
    await expect(transcribeRecording({ fetch: async () => { throw new TypeError('x') } }, options, chunk())).rejects.toThrow('cannot be reached')
  })
})

it('puts Japanese and Chinese together without spaces, and other languages with them', () => {
  expect(joinWords(['ログインページの', '', 'テストを追加して'], 'ja')).toBe('ログインページのテストを追加して')
  expect(joinWords(['修复', '登录'], 'zh-CN')).toBe('修复登录')
  expect(joinWords(['run the', 'tests again'], 'en')).toBe('run the tests again')
  expect(joinWords(['다시', '실행해'], 'ko')).toBe('다시 실행해')
})
