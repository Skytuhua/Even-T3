import type { ThreadLive } from '../t3/activity'
import { imagesIn, type ThreadImage } from './find'

/** How many of the newest tool results to ask about when a thread opens. */
const LOOK_BACK = 15
/** Tools that only ever return text, so asking would be a wasted request. */
const TEXT_TOOLS = /^(?:bash|edit|glob|grep|killshell|ls|multiedit|notebookedit|skill|task|todowrite|toolsearch|webfetch|websearch|write)$/i

/**
 * The pictures of one open thread, kept up to date. T3 leaves tool results out of threads, so this asks,
 * one at a time and once each, how many pictures the newest ones returned.
 */
export class ThreadImages {
  list: ThreadImage[] = []
  private live: Pick<ThreadLive, 'messages' | 'tools'> = { messages: [], tools: [] }
  private counts = new Map<string, number>()
  private closed = false
  private asking = false

  constructor(
    private readonly threadId: string,
    private readonly count: (itemId: string) => Promise<number>,
    private readonly changed: () => void,
  ) {}

  update(live: Pick<ThreadLive, 'messages' | 'tools'>) {
    this.live = live
    this.list = imagesIn(live, this.threadId, this.counts)
    void this.ask()
  }

  close() { this.closed = true }

  private next(): string | undefined {
    const unknown = (this.live.tools ?? []).filter(t => t.omitted && !t.viewed && !TEXT_TOOLS.test(t.name)).slice(-LOOK_BACK)
    return unknown.findLast(t => !this.counts.has(t.itemId))?.itemId
  }

  private async ask() {
    if (this.asking) return
    this.asking = true
    for (let id = this.next(); id && !this.closed; id = this.next()) {
      // One that fails counts as none: the thread still shows, and opening it again asks again.
      const count = await this.count(id).catch(() => 0)
      this.counts.set(id, count)
      if (!count || this.closed) continue
      this.list = imagesIn(this.live, this.threadId, this.counts)
      this.changed()
    }
    this.asking = false
  }
}
