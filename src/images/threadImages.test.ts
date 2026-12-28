import { describe, expect, it, vi } from 'vitest'
import type { ToolResult } from '../t3/activity'
import { ThreadImages } from './threadImages'

const tool = (itemId: string, name = 'screenshot', extra: Partial<ToolResult> = {}): ToolResult => ({ itemId, name, at: '2026-12-22T10:00:00Z', omitted: true, ...extra })
const settle = () => new Promise(resolve => setTimeout(resolve))

describe('pictures of an open thread', () => {
  it('asks about each tool result once, newest first, one at a time', async () => {
    let busy = 0
    const count = vi.fn(async (id: string) => { expect(++busy).toBe(1); await settle(); busy--; return id === 'b' ? 2 : 0 })
    const changed = vi.fn()
    const images = new ThreadImages('t', count, changed)
    const live = { messages: [], tools: [tool('a'), tool('b'), tool('text', 'Bash'), tool('seen', 'Read', { viewed: '/a.png' })] }
    images.update(live)
    images.update(live)
    await vi.waitFor(() => expect(count).toHaveBeenCalledTimes(2))
    await settle(); await settle()
    images.update(live)
    await settle()
    expect(count.mock.calls).toEqual([['b'], ['a']])
    expect(changed).toHaveBeenCalledTimes(1)
    expect(images.list.map(i => i.name)).toEqual(['screenshot 1', 'screenshot 2', 'a.png'])
  })

  it('goes on after a result the server cannot give', async () => {
    const count = vi.fn(async (id: string) => { if (id === 'b') throw new Error('gone'); return 1 })
    const images = new ThreadImages('t', count, () => {})
    images.update({ messages: [], tools: [tool('a'), tool('b')] })
    await vi.waitFor(() => expect(images.list).toHaveLength(1))
  })

  it('stops asking once the thread is closed', async () => {
    const count = vi.fn(async () => 1)
    const changed = vi.fn()
    const images = new ThreadImages('t', count, changed)
    images.update({ messages: [], tools: [tool('a'), tool('b')] })
    images.close()
    await settle()
    expect(count).toHaveBeenCalledTimes(1)
    expect(changed).not.toHaveBeenCalled()
  })

  it('does not go through a long history', async () => {
    const count = vi.fn(async () => 0)
    new ThreadImages('t', count, () => {}).update({ messages: [], tools: Array.from({ length: 60 }, (_, i) => tool(`t${i}`)) })
    for (let i = 0; i < 40; i++) await settle()
    expect(count).toHaveBeenCalledTimes(15)
  })
})
