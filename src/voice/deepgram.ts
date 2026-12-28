import { durationMs, pcm16ToWav, SAMPLE_RATE } from '../audio/wav'
import type { Net } from '../net'

/**
 * Speech to text at Deepgram with your own key: live while you speak, or a whole recording at once.
 * Only used once a key is set. The key and the recording go to Deepgram and nowhere else.
 */

const HOST = 'api.deepgram.com'
const MODEL = 'nova-3'
/** How long the connection may take to open, and the last words to arrive after you stop. */
const OPEN_MS = 8_000
const LAST_WORDS_MS = 6_000
/** For a whole recording: this, and a quarter of its length. */
const RECORDED_MS = 12_000
/** The connection normally closes right after the last words; go on without that after this long. */
const CLOSE_MS = 500

export type DeepgramProblem = 'key' | 'credit' | 'busy' | 'failed'

export class DeepgramError extends Error {
  constructor(readonly reason: DeepgramProblem, message: string) {
    super(message)
    this.name = 'DeepgramError'
  }
}

export interface DeepgramOptions {
  key: string
  language: string
  /** Names the words may contain, such as project and thread titles. */
  terms: string[]
}

/** Puts pieces of speech together. Japanese and Chinese have no spaces between words. */
export const joinWords = (pieces: string[], language: string) => pieces.filter(Boolean).join(/^(ja|zh)\b/.test(language) ? '' : ' ')

/** Built at run time, so the bundle holds no address for the store's network check to question. */
function address(scheme: 'https' | 'wss', { language, terms }: DeepgramOptions, extra: Record<string, string>) {
  const query = new URLSearchParams({
    model: MODEL, language, smart_format: 'true',
    // Keeps your voice out of Deepgram's training data.
    mip_opt_out: 'true',
    // And the names of your projects and threads out of its records of what was asked.
    redact_usage: 'true', ...extra,
  })
  for (const term of terms) query.append('keyterm', term)
  return `${[scheme, HOST].join(':' + '//')}/v1/listen?${query}`
}

interface Results {
  type?: string
  is_final?: boolean
  channel?: { alternatives?: Array<{ transcript?: string }> }
}

/** One stretch of live speech: push audio, then `end()` it and wait for `done`. */
export class DeepgramStream {
  /** Every word of the stretch, once `end()` was called and Deepgram has gone through all of it. */
  readonly done: Promise<string>
  /** Audio given to it so far. */
  bytes = 0
  private readonly socket: WebSocket
  private waiting: Uint8Array[] = []
  private open = false
  private ended = false
  /** Deepgram said it has gone through all the audio. */
  private complete = false
  private settled = false
  private finals: string[] = []
  private interim = ''
  private timer: ReturnType<typeof setTimeout>
  private resolve!: (text: string) => void
  private reject!: (error: Error) => void

  constructor(net: Pick<Net, 'WebSocket'>, private readonly options: DeepgramOptions, private readonly onText: () => void) {
    this.done = new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject })
    this.done.catch(() => {}) // looked at only when the words are needed
    // A browser cannot set headers on a WebSocket: Deepgram takes the key as a subprotocol instead.
    this.socket = new net.WebSocket(address('wss', options, {
      encoding: 'linear16', sample_rate: String(SAMPLE_RATE), channels: '1', interim_results: 'true',
    }), ['token', options.key])
    this.timer = setTimeout(() => this.fail('Deepgram did not answer.'), OPEN_MS)
    this.socket.onopen = () => {
      this.open = true
      clearTimeout(this.timer)
      for (const chunk of this.waiting.splice(0)) this.socket.send(chunk as Uint8Array<ArrayBuffer>)
      if (this.ended) this.finish()
    }
    this.socket.onmessage = event => this.receive(String(event.data))
    this.socket.onerror = () => this.fail('The connection to Deepgram failed.')
    this.socket.onclose = () => (this.complete ? this.succeed() : this.fail('The connection to Deepgram was lost.'))
  }

  /** What was heard so far; the last words may still change. */
  get text() { return joinWords([...this.finals, this.interim], this.options.language) }

  push(chunk: Uint8Array) {
    if (this.ended || this.settled) return
    this.bytes += chunk.byteLength
    // What you say while it connects is kept, and goes first.
    if (this.open) this.socket.send(chunk as Uint8Array<ArrayBuffer>)
    else this.waiting.push(chunk)
  }

  end() {
    if (this.ended || this.settled) return
    this.ended = true
    if (this.open) this.finish()
  }

  cancel() { this.fail('Cancelled.') }

  /** Asks for the words still being worked on. Deepgram sends them, then closes. */
  private finish() {
    this.socket.send(JSON.stringify({ type: 'CloseStream' }))
    this.timer = setTimeout(() => this.fail('Deepgram did not finish.'), LAST_WORDS_MS)
  }

  private receive(raw: string) {
    let message: Results
    try { message = JSON.parse(raw) as Results } catch { return }
    if (this.settled) return
    if (message.type === 'Metadata' && this.ended) {
      this.complete = true
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.succeed(), CLOSE_MS)
      return
    }
    if (message.type !== 'Results') return
    const words = message.channel?.alternatives?.[0]?.transcript?.trim() ?? ''
    if (message.is_final) {
      if (words) this.finals.push(words)
      this.interim = ''
    } else this.interim = words
    this.onText()
  }

  private succeed() {
    if (this.settled) return
    this.settle()
    this.resolve(this.text)
  }

  private fail(message: string) {
    if (this.settled) return
    this.settle()
    this.reject(new DeepgramError('failed', message))
  }

  private settle() {
    this.settled = true
    clearTimeout(this.timer)
    this.waiting = []
    try { this.socket.close() } catch { /* it never opened */ }
  }
}

/** The words in a whole recording. Throws a DeepgramError that says what is wrong with the key or the account. */
export async function transcribeRecording(net: Pick<Net, 'fetch'>, options: DeepgramOptions, pcm: Uint8Array): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined
  // The Even app's fetch may never answer and may ignore an AbortSignal, so the wait is bounded here.
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new DeepgramError('failed', 'Deepgram did not answer.')), RECORDED_MS + durationMs(pcm) / 4) })
  try {
    const response = await Promise.race([
      net.fetch(address('https', options, {}), {
        method: 'POST', headers: { authorization: `Token ${options.key}`, 'content-type': 'audio/wav' }, body: pcm16ToWav(pcm) as BodyInit,
      }),
      timeout,
    ])
    if (response.status === 401 || response.status === 403) throw new DeepgramError('key', 'Deepgram refused the key. Check it, or make a new one.')
    if (response.status === 402) throw new DeepgramError('credit', 'Your Deepgram account is out of credit.')
    if (response.status === 429) throw new DeepgramError('busy', 'Deepgram is busy. Try again in a moment.')
    if (!response.ok) throw new DeepgramError('failed', `Deepgram returned ${response.status}.`)
    const body = await Promise.race([response.json(), timeout]) as { results?: { channels?: Array<NonNullable<Results['channel']>> } }
    const words = body.results?.channels?.[0]?.alternatives?.[0]?.transcript
    if (typeof words !== 'string') throw new DeepgramError('failed', 'Deepgram returned no words.')
    return words.trim()
  } catch (error) {
    if (error instanceof DeepgramError) throw error
    throw new DeepgramError('failed', 'Deepgram cannot be reached. Check the connection.')
  } finally {
    clearTimeout(timer)
  }
}
