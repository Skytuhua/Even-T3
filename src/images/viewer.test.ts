import { describe, expect, it, vi } from 'vitest'
import { ImageError } from '../t3/assets'
import type { ThreadImage } from './find'
import { TILES, type Look, type Picture, type Tile } from './raster'
import { ImageViewer, type Drawing } from './viewer'

const image = (name: string): ThreadImage => ({ key: `k-${name}`, name, at: '', from: 'agent', source: { _tag: 'media-file', threadId: 't', path: name } })
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }

function setup(names = ['a', 'b', 'c'], size = { w: 1280, h: 800 }) {
  const closed: string[] = []
  const waiting = new Map<string, { resolve(): void; reject(error: Error): void }>()
  const load = vi.fn((i: ThreadImage) => new Promise<Blob>((resolve, reject) => waiting.set(i.name, { resolve: () => resolve(Object.assign(new Blob([i.name]), { of: i.name })), reject })))
  const drawing: Drawing = {
    decode: async blob => ({ ...size, url: `blob:${(blob as Blob & { of: string }).of}`, image: null as never, of: (blob as Blob & { of: string }).of, close() { closed.push((blob as Blob & { of: string }).of) } }) as Picture,
    study: (_, invert) => ({ photo: false, bright: false, low: 0, high: 255, invert: invert === true }) as Look & { invert: boolean },
    render: async (picture, view, look) => TILES.map((t, i): Tile => ({ ...t, key: `${(picture as Picture & { of: string }).of}/${view.zoom}/${view.part}/${look.invert}/${i}`, png: new Uint8Array() })),
  }
  const changed = vi.fn()
  const viewer = new ImageViewer(names.map(image), load, changed, 'auto', drawing)
  const shows = () => viewer.tiles[0]?.key.split('/').slice(0, 3).join('/') ?? null
  const arrive = async (name: string) => { waiting.get(name)!.resolve(); await settle() }
  return { viewer, load, changed, closed, waiting, shows, arrive }
}

describe('looking through pictures', () => {
  it('starts with the newest and gets the one before it ready', async () => {
    const { viewer, load, shows, arrive } = setup()
    viewer.start()
    expect(viewer.caption.left).toBe('3/3  loading c…')
    await arrive('c')
    expect(shows()).toBe('c/1/0')
    expect(viewer.caption).toEqual({ left: '3/3  c', right: 'swipe: more · tap: zoom' })
    expect(viewer.shownPicture).toEqual({ name: 'c', url: 'blob:c' })
    expect(load.mock.calls.map(c => c[0].name)).toEqual(['c', 'b'])
  })

  it('never draws a picture that arrives after you moved on', async () => {
    const { viewer, shows, arrive } = setup()
    viewer.start()
    viewer.swipe(-1)
    await arrive('c')
    expect(shows()).toBeNull()
    await arrive('b')
    expect(shows()).toBe('b/1/0')
  })

  it('stops at both ends', async () => {
    const { viewer, shows, arrive } = setup(['a', 'b'])
    viewer.start()
    await arrive('b')
    viewer.swipe(1)
    await settle()
    expect(shows()).toBe('b/1/0')
    viewer.swipe(-1); viewer.swipe(-1)
    await arrive('a')
    expect(shows()).toBe('a/1/0')
  })

  it('zooms with taps, moves around with swipes and comes back to the whole picture', async () => {
    const { viewer, shows, arrive } = setup(['a'])
    viewer.start()
    await arrive('a')
    expect(viewer.caption.right).toBe('tap: zoom')
    viewer.swipe(1)
    expect(viewer.zoomed).toBe(false)
    viewer.tap(); await settle()
    expect(shows()).toBe('a/2/0')
    expect(viewer.caption).toEqual({ left: '2×  part 1/6', right: 'swipe: move · tap: closer' })
    viewer.swipe(1); await settle()
    expect(shows()).toBe('a/2/1')
    viewer.tap(); await settle()
    expect(shows()).toMatch(/^a\/4\//)
    expect(viewer.caption.right).toBe('swipe: move · tap: whole')
    viewer.tap(); await settle()
    expect(shows()).toBe('a/1/0')
  })

  it('starts the next picture whole, even after zooming into this one', async () => {
    const { viewer, shows, arrive } = setup(['a', 'b'])
    viewer.start()
    await arrive('b')
    viewer.tap(); await settle()
    viewer.tap(); viewer.tap(); await settle()
    viewer.swipe(-1)
    await arrive('a')
    expect(shows()).toBe('a/1/0')
  })

  it('says why a picture cannot be shown, and a tap tries again', async () => {
    const { viewer, load, shows, waiting, arrive } = setup(['a'])
    viewer.start()
    waiting.get('a')!.reject(new ImageError('gone', 'This picture is no longer on the computer.'))
    await settle()
    expect(viewer.problem).toBe('This picture is no longer on the computer.')
    expect(viewer.tiles).toEqual([])
    viewer.tap()
    expect(load).toHaveBeenCalledTimes(2)
    await arrive('a')
    expect(viewer.problem).toBeNull()
    expect(shows()).toBe('a/1/0')
  })

  it('says so when the phone cannot read the file', async () => {
    const changed = vi.fn()
    const viewer = new ImageViewer([image('a')], async () => new Blob(['x']), changed, 'auto', { decode: () => Promise.reject(new Error('decode')) } as never)
    viewer.start()
    await vi.waitFor(() => expect(viewer.problem).toBe('This phone can’t open that kind of picture.'))
  })

  it('stays on the picture being looked at when the agent makes another', async () => {
    const { viewer, shows, arrive } = setup(['a', 'b'])
    viewer.start()
    await arrive('b')
    viewer.tap(); await settle()
    viewer.update([image('a'), image('b'), image('c')])
    await settle()
    expect(shows()).toBe('b/2/0')
    viewer.tap(); viewer.tap(); await settle()
    expect(viewer.caption.left).toBe('2/3  b')
  })

  it('moves to a picture that is left when the one on show goes away', async () => {
    const { viewer, shows, arrive } = setup(['a', 'b'])
    viewer.start()
    await arrive('b')
    viewer.update([image('a')])
    await arrive('a')
    expect(shows()).toBe('a/1/0')
    viewer.update([])
    await settle()
    expect(viewer.image).toBeUndefined()
    expect(viewer.tiles).toEqual([])
  })

  it('swaps light and dark when asked, and keeps that while zooming', async () => {
    const { viewer, arrive } = setup(['a'])
    viewer.start()
    await arrive('a')
    viewer.swap(); await settle()
    expect(viewer.tiles[0].key).toBe('a/1/0/true/0')
    viewer.tap(); await settle()
    expect(viewer.tiles[0].key).toBe('a/2/0/true/0')
  })

  it('lets go of pictures it no longer needs, and of all when it closes', async () => {
    const { viewer, closed, changed, arrive } = setup(['a', 'b', 'c', 'd', 'e', 'f'])
    viewer.start()
    for (const name of ['f', 'e', 'd', 'c', 'b', 'a']) { await arrive(name); viewer.swipe(-1); await settle() }
    expect(closed).toEqual(['f', 'e'])
    viewer.close()
    await settle()
    expect(closed.sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    changed.mockClear()
    await settle()
    expect(changed).not.toHaveBeenCalled()
  })
})
