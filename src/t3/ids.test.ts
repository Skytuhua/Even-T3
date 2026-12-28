import { describe, expect, it } from 'vitest'
import { applyEvent, fromSnapshot } from './activity'
import { expandIds } from './ids'

const ids = ['thread:1', 'message:1', 'request:1', 'item:1', 'turn:1']

describe('compact ids', () => {
  it('are put back wherever T3 shortens them, and nowhere else', () => {
    const snapshot = {
      ids,
      projection: {
        thread: { id: 0, title: 'Fix it', runCount: 1 },
        messages: [{ id: 1, turnId: 4, text: 'hi', relatedIds: [2, 3, 99], attachments: [{ id: 1 }] }],
        visibleTurnItems: [{ id: 3, position: 2, item: { id: 3, requestId: 2, exitCode: 1, input: { id: 1 } } }],
        updatedAt: 'now',
      },
    }
    expect(expandIds(snapshot)).toEqual({
      projection: {
        thread: { id: 'thread:1', title: 'Fix it', runCount: 1 },
        messages: [{ id: 'message:1', turnId: 'turn:1', text: 'hi', relatedIds: ['request:1', 'item:1', 99], attachments: [{ id: 1 }] }],
        visibleTurnItems: [{ id: 'item:1', position: 2, item: { id: 'item:1', requestId: 'request:1', exitCode: 1, input: { id: 1 } } }],
        updatedAt: 'now',
      },
    })
  })

  it('leaves a thread from an older server, with full ids, as it is', () => {
    const snapshot = { projection: { messages: [{ id: 'message:1' }] } }
    expect(expandIds(snapshot)).toEqual({ projection: { messages: [{ id: 'message:1' }] } })
  })

  it('let a live update replace the reply it changes instead of showing it twice', () => {
    const live = fromSnapshot({
      snapshotSequence: 1, ids,
      projection: { messages: [{ id: 1, role: 'assistant', text: 'Half a rep', streaming: true, createdAt: '2026-12-22T10:00:00Z' }] as never, visibleTurnItems: [] },
    })
    const next = applyEvent(live, {
      kind: 'event', event: { sequence: 2, type: 'message.updated', payload: { id: 'message:1', role: 'assistant', text: 'Half a reply, now whole', streaming: false, createdAt: '2026-12-22T10:00:00Z' } },
    } as never)
    expect(next.messages.map(m => m.text)).toEqual(['Half a reply, now whole'])
  })
})
