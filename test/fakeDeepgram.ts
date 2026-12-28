import { vi } from 'vitest'
import type { Net } from '../src/net'

/**
 * A pretend Deepgram. Live: each chunk of audio "says" the next words given to `say`, first as a guess and
 * then for certain. As the real one does, it answers CloseStream with the remaining words, a Metadata message, and a close.
 */
export function fakeDeepgram(options: { openMs?: number; key?: string } = {}) {
  const sockets: FakeSocket[] = []
  const state = {
    key: options.key ?? 'good-key', status: 200, recorded: 'words from the recording',
    /** Live connections are refused, as on a network that blocks them. */
    refuse: false,
    /** After CloseStream it says nothing more. */
    silent: false,
  }
  let script: string[] = []

  class FakeSocket {
    static readonly OPEN = 1
    readyState = 0
    onopen: (() => void) | null = null
    onmessage: ((event: { data: string }) => void) | null = null
    onerror: (() => void) | null = null
    onclose: (() => void) | null = null
    audio: Uint8Array[] = []
    texts: string[] = []
    private guess = ''

    constructor(readonly url: string, readonly protocols: string[]) {
      sockets.push(this)
      setTimeout(() => {
        if (this.readyState === 3) return
        if (state.refuse || state.status !== 200 || protocols[1] !== state.key) { this.onerror?.(); return this.drop() }
        this.readyState = 1
        this.onopen?.()
      }, options.openMs ?? 20)
    }

    send(data: Uint8Array | string) {
      if (this.readyState !== 1) throw new Error('not open')
      if (typeof data === 'string') {
        this.texts.push(data)
        if (JSON.parse(data).type === 'CloseStream' && !state.silent) setTimeout(() => {
          this.settle()
          this.tell({ type: 'Metadata', duration: 1 })
          this.drop()
        }, 30)
        return
      }
      this.audio.push(data)
      const words = script.shift()
      if (words === undefined) return
      this.settle()
      this.guess = words
      this.tell({ type: 'Results', is_final: false, channel: { alternatives: [{ transcript: words }] } })
    }

    close() { this.readyState = 3 }
    drop() { this.readyState = 3; this.onclose?.() }
    private settle() {
      if (this.guess) this.tell({ type: 'Results', is_final: true, channel: { alternatives: [{ transcript: this.guess }] } })
      this.guess = ''
    }
    private tell(message: object) { this.onmessage?.({ data: JSON.stringify(message) }) }
  }

  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const authorized = (init.headers as Record<string, string>).authorization === `Token ${state.key}`
    const status = authorized ? state.status : 401
    return new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: state.recorded }] }] } }), { status })
  })

  return {
    net: { fetch, WebSocket: FakeSocket, inEven: false } as unknown as Net,
    fetch, sockets, state,
    say: (...words: string[]) => { script = words },
  }
}
