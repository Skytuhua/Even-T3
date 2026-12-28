import { BYTES_PER_SECOND } from '../audio/wav'
import type { Net } from '../net'
import type { Store } from '../t3/session'
import { DeepgramError, DeepgramStream, joinWords, transcribeRecording, type DeepgramOptions } from './deepgram'

const KEY_STORAGE = 't3g2.deepgramKey'

export interface DictationSettings { liveVoice: boolean; voiceLanguage: string }
/** What a key test found: whether words come while you speak, only after you let go, or not at all. */
export type KeyTest = { ok: true; live: boolean } | { ok: false; message: string }

/**
 * One voice message as it is spoken. Pausing ends a stretch and continuing starts another, so a pause
 * can last as long as you like: Deepgram closes a connection that goes quiet.
 */
export class LiveWords {
  private stretches: DeepgramStream[] = []
  private current: DeepgramStream | null = null

  constructor(private readonly connect: () => DeepgramStream, private readonly language = 'en') {}

  /** Opens the connection for the next stretch. Called before the microphone opens, so it is ready sooner. */
  begin() {
    if (this.current) return
    this.current = this.connect()
    this.stretches.push(this.current)
  }

  push(chunk: Uint8Array) { this.current?.push(chunk) }

  /** The microphone is off: the rest of the words are asked for. */
  end() {
    if (!this.current) return
    if (this.current.bytes) this.current.end()
    else { this.current.cancel(); this.stretches.pop() }
    this.current = null
  }

  /** What was heard so far, for the screen. */
  get text() { return joinWords(this.stretches.map(s => s.text), this.language) }

  /** All the words, or null when a part of these `bytes` of audio was missed. */
  async words(bytes: number): Promise<string | null> {
    this.end()
    if (this.stretches.reduce((sum, s) => sum + s.bytes, 0) !== bytes) return null
    try { return joinWords(await Promise.all(this.stretches.map(s => s.done)), this.language) } catch { return null }
  }

  cancel() {
    for (const stretch of this.stretches) stretch.cancel()
    this.stretches = []
    this.current = null
  }
}

/** Deepgram as this phone is set up to use it: the key, and whether it works. */
export class Dictation {
  /** What is wrong with the key or the account. While set, Deepgram is not asked: your T3 machine is. */
  problem: DeepgramError | null = null
  private secret = ''
  private listeners = new Set<() => void>()

  constructor(private readonly net: Net, private readonly store: Store, private readonly settings: () => DictationSettings) {}

  async init() { this.secret = (await this.store.get(KEY_STORAGE)) ?? '' }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  get hasKey() { return this.secret !== '' }
  /** The end of the key, to recognise it by. The rest is never shown again. */
  get keyEnd() { return this.secret.slice(-4) }
  /** Words can be had from Deepgram now. */
  get ready() { return this.hasKey && !this.problem && this.settings().liveVoice }

  /** Keeps the key on this phone, or forgets it when empty. */
  async setKey(key: string) {
    this.secret = key.trim()
    this.problem = null
    if (this.secret) await this.store.set(KEY_STORAGE, this.secret)
    else await this.store.remove(KEY_STORAGE)
    this.changed()
  }

  /** Starts listening to a voice message; `terms` are names that may come up in it. */
  listen(terms: string[], onText: () => void): LiveWords {
    return new LiveWords(() => new DeepgramStream(this.net, this.options(terms), onText), this.settings().voiceLanguage)
  }

  /** The words in a recording that was not, or not wholly, heard live. Null when Deepgram cannot say. */
  async transcribe(pcm: Uint8Array, terms: string[]): Promise<string | null> {
    try {
      return await transcribeRecording(this.net, this.options(terms), pcm)
    } catch (error) {
      this.note(error)
      return null
    }
  }

  /** Tries a key on a moment of silence, which costs next to nothing. */
  async test(key = this.secret): Promise<KeyTest> {
    const options = { ...this.options([]), key: key.trim() }
    const silence = new Uint8Array(BYTES_PER_SECOND / 2)
    try {
      await transcribeRecording(this.net, options, silence)
    } catch (error) {
      if (options.key === this.secret) this.note(error)
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
    if (options.key === this.secret) { this.problem = null; this.changed() }
    const stream = new DeepgramStream(this.net, options, () => {})
    stream.push(silence)
    stream.end()
    return { ok: true, live: await stream.done.then(() => true, () => false) }
  }

  private options(terms: string[]): DeepgramOptions {
    return { key: this.secret, language: this.settings().voiceLanguage, terms }
  }

  /** Remembers a problem that will not go away by itself. */
  private note(error: unknown) {
    if (!(error instanceof DeepgramError) || (error.reason !== 'key' && error.reason !== 'credit')) return
    this.problem = error
    this.changed()
  }

  private changed() { for (const listener of this.listeners) listener() }
}
