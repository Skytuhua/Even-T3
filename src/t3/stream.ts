import type { Net } from '../net'
import { socketUrl } from './auth'
import { failureMessage } from './rpc'
import type { Session } from './session'

export interface StreamHandle {
  close(): void
}

interface StreamOptions<T> {
  net: Net
  session: Session
  tag: string
  /** Re-evaluated on every (re)connect so callers can resume from their last sequence. */
  payload: () => unknown
  onItem: (item: T) => void
  /** The server has the subscription. On a quiet one, `live` comes only with the first item. */
  onOpen?: () => void
  onState?: (state: 'connecting' | 'live' | 'retrying') => void
  onAuthLost?: () => void
}

/** T3 answers a ping at once, so a socket that stays silent this long after one is dead. */
const PING_EVERY_MS = 20_000
const BACKOFF_MS = [500, 1_000, 2_000, 5_000, 10_000]

/**
 * A long-lived RPC subscription. Frames arrive as `Chunk` batches that must each be acked; any
 * failure or close reconnects with backoff and a fresh socket ticket, so a phone sleeping or
 * changing network recovers on its own.
 */
export function openStream<T>(options: StreamOptions<T>): StreamHandle {
  let closed = false
  let socket: WebSocket | null = null
  let attempt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let pinger: ReturnType<typeof setInterval> | undefined

  const retry = () => {
    if (closed) return
    options.onState?.('retrying')
    timer = setTimeout(connect, BACKOFF_MS[Math.min(attempt++, BACKOFF_MS.length - 1)])
  }

  async function connect() {
    if (closed) return
    options.onState?.('connecting')
    let url: string
    try {
      url = await socketUrl(options.net, options.session)
    } catch (error) {
      if (closed) return
      if (error instanceof Error && error.name === 'AuthError') return options.onAuthLost?.()
      return retry()
    }
    if (closed) return
    const id = String(Math.random()).slice(2)
    const ws = new options.net.WebSocket(url)
    socket = ws
    let silent = false
    // A socket may also never open and never say so.
    pinger = setInterval(() => lost(), PING_EVERY_MS)
    ws.onopen = () => {
      clearInterval(pinger)
      pinger = setInterval(() => {
        if (silent) return lost()
        silent = true
        ws.send('{"_tag":"Ping"}')
      }, PING_EVERY_MS)
      ws.send(JSON.stringify({ _tag: 'Request', id, tag: options.tag, payload: options.payload(), headers: [] }))
      options.onOpen?.()
    }
    ws.onmessage = event => {
      if (closed || socket !== ws) return
      silent = false
      let frame: { _tag: string; requestId?: string; values?: T[]; exit?: { _tag: string } }
      try { frame = JSON.parse(String(event.data)) } catch { return }
      if (frame._tag === 'Chunk' && String(frame.requestId) === id) {
        attempt = 0
        options.onState?.('live')
        for (const value of frame.values ?? []) options.onItem(value)
        ws.send(JSON.stringify({ _tag: 'Ack', requestId: id }))
      } else if (frame._tag === 'Exit' && String(frame.requestId) === id) {
        // The server ended the stream (for example a failure). Reconnect rather than going quiet.
        ws.close()
        if (frame.exit && frame.exit._tag === 'Failure') console.warn('[t3-code-glasses] stream failed:', failureMessage(frame.exit as never))
      }
    }
    ws.onerror = () => { /* onclose follows */ }
    const lost = () => {
      if (socket !== ws) return
      socket = null
      clearInterval(pinger)
      try { ws.close() } catch { /* already closed */ }
      retry()
    }
    ws.onclose = lost
  }

  void connect()
  return {
    close() {
      closed = true
      clearTimeout(timer)
      clearInterval(pinger)
      const ws = socket
      socket = null
      try { ws?.close() } catch { /* already closed */ }
    },
  }
}
