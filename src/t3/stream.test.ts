import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Net } from '../net'
import type { Session } from './session'
import { openStream } from './stream'

/** A server socket that the test answers by hand. */
class Socket {
  static opened: Socket[] = []
  onopen?: () => void
  onmessage?: (event: { data: string }) => void
  onclose?: () => void
  sent: { id: string; _tag: string }[] = []
  constructor() { Socket.opened.push(this) }
  send(frame: string) { this.sent.push(JSON.parse(frame)) }
  close() { this.onclose?.() }
  answer(frame: object) { this.onmessage?.({ data: JSON.stringify({ requestId: this.sent[0].id, ...frame }) }) }
}
const net = { fetch: async () => Response.json({ ticket: 'one-use' }), WebSocket: Socket, inEven: false } as unknown as Net
const session = { origin: 'https://desk.example', accessToken: 'secret-token', expiresAt: Number.MAX_SAFE_INTEGER } as unknown as Session

beforeEach(() => { vi.useFakeTimers(); Socket.opened = [] })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

it('says why the server ended a stream, and connects again', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const [onItem, onState] = [vi.fn(), vi.fn()]
  const stream = openStream({ net, session, tag: 'threads', payload: () => ({}), onItem, onState })
  await vi.advanceTimersByTimeAsync(0)
  const [first] = Socket.opened
  first.onopen?.()
  first.answer({ _tag: 'Chunk', values: ['a', 'b'] })
  expect(onItem.mock.calls).toEqual([['a'], ['b']])
  expect(first.sent.map(f => f._tag)).toEqual(['Request', 'Ack'])
  first.answer({ _tag: 'Exit', exit: { _tag: 'Failure', cause: [{ _tag: 'Fail', error: { message: 'Projection is behind' } }] } })
  expect(warn).toHaveBeenCalledExactlyOnceWith('[t3-code-glasses] stream failed:', 'Projection is behind')
  expect(onState).toHaveBeenLastCalledWith('retrying')
  await vi.advanceTimersByTimeAsync(500)
  expect(Socket.opened).toHaveLength(2)
  stream.close()
})

it('does not connect again once it is closed', async () => {
  const stream = openStream({ net, session, tag: 'threads', payload: () => ({}), onItem: () => {} })
  await vi.advanceTimersByTimeAsync(0)
  stream.close()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(Socket.opened).toHaveLength(1)
})
