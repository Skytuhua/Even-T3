import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubCanvas, type FakePicture } from '../../test/fakeCanvas'
import { BLANK, fitScale, greys, lookAt, needsPaper, parts, render, samePart, study, TILES, toLevels, VIEW_H, VIEW_W, zooms, type Picture } from './raster'

const page = { w: 1280, h: 800 }
const picture = (w: number, h: number, at: FakePicture['at']): Picture => ({ w, h, url: '', image: { at } as unknown as CanvasImageSource, close() {} })
/** White, with a black block in the middle. */
const lightPage: FakePicture['at'] = (x, y) => (x > 0.4 && x < 0.6 && y > 0.4 && y < 0.6 ? [0, 0, 0] : [255, 255, 255])
const darkPage: FakePicture['at'] = (x, y) => (x > 0.4 && x < 0.6 && y > 0.4 && y < 0.6 ? [255, 255, 255] : [24, 24, 28])
/** Every shade, like a photo. */
const photo: FakePicture['at'] = (x, y) => { const v = Math.floor(256 * ((x * 7 + y * 3) % 1)); return [v, v, v] }

describe('fitting a picture on the glasses', () => {
  it('keeps the tiles inside what the glasses take', () => {
    expect(TILES).toHaveLength(4)
    for (const t of TILES) expect(t.w <= 288 && t.h <= 144 && t.x + t.w <= 576 && t.y + t.h <= VIEW_H).toBe(true)
  })

  it('shows the whole of it first, then closer until it is at full size', () => {
    expect(page.w * fitScale(page)).toBeLessThanOrEqual(VIEW_W)
    expect(page.h * fitScale(page)).toBeCloseTo(VIEW_H)
    expect(zooms(page)).toEqual([1, 2, 4])
    expect(zooms({ w: 3840, h: 2160 })).toEqual([1, 2, 4, 8, 16])
  })

  it('does not blow up an icon into blocks', () => {
    expect(fitScale({ w: 16, h: 16 })).toBe(3)
    expect(zooms({ w: 16, h: 16 })).toEqual([1])
    expect(zooms({ w: 576, h: 260 })).toEqual([1, 2])
  })

  it('copes with a picture that is one pixel high, and one that is very tall', () => {
    expect(parts({ w: 5000, h: 1 }, 1)).toHaveLength(1)
    const tall = { w: 1000, h: 20_000 }
    const steps = parts(tall, zooms(tall).at(-1)!)
    expect(steps.at(-1)!.y + VIEW_H).toBe(Math.round(tall.h * fitScale(tall) * zooms(tall).at(-1)!))
  })

  it('covers all of a zoomed picture, in reading order, with some overlap', () => {
    const steps = parts(page, 2)
    const width = Math.round(page.w * fitScale(page) * 2)
    const height = Math.round(page.h * fitScale(page) * 2)
    expect(steps[0]).toEqual({ x: 0, y: 0 })
    expect(steps.at(-1)).toEqual({ x: width - VIEW_W, y: height - VIEW_H })
    expect(steps[1].y).toBe(0)
    const across = [...new Set(steps.map(s => s.x))]
    for (let i = 1; i < across.length; i++) expect(across[i] - across[i - 1]).toBeLessThan(VIEW_W)
  })

  it('stays at the same spot when it zooms closer', () => {
    expect(samePart(page, { zoom: 1, part: 0 }, 2)).toBe(0)
    const last = parts(page, 2).length - 1
    const closer = parts(page, 4)[samePart(page, { zoom: 2, part: last }, 4)]
    expect(closer.x).toBeGreaterThan(VIEW_W)
    expect(closer.y).toBeGreaterThan(VIEW_H)
  })
})

describe('making a picture readable', () => {
  beforeEach(stubCanvas)
  afterEach(() => vi.unstubAllGlobals())

  it('swaps light and dark on a bright page, so it does not glare, but not on a dark one or a photo', () => {
    expect(study(picture(1280, 800, lightPage), 'auto')).toMatchObject({ photo: false, bright: true, invert: true })
    expect(study(picture(1280, 800, darkPage), 'auto')).toMatchObject({ photo: false, bright: false, invert: false })
    expect(study(picture(1280, 800, photo), 'auto')).toMatchObject({ photo: true, invert: false })
    expect(study(picture(1280, 800, lightPage), false).invert).toBe(false)
  })

  it('makes a dark background fully see-through and keeps the content bright', () => {
    const look = study(picture(1280, 800, darkPage), 'auto')
    const levels = toLevels(Float32Array.from([greys([24, 24, 28, 255])[0], 255]), 2, look)
    expect([...levels]).toEqual([0, 15])
  })

  it('keeps a pale panel on a bright page faint, and grey text readable', () => {
    const look = { photo: false, low: 4, high: 231, invert: true }
    const [paper, panel, greyText, ink] = toLevels(Float32Array.from([255, 231, 114, 24]), 4, look)
    expect(paper).toBe(0)
    expect(panel).toBe(1)
    expect(greyText).toBeGreaterThanOrEqual(6)
    expect(ink).toBe(15)
  })

  it('shows see-through parts as nothing, and handles one flat colour', () => {
    expect([...greys([255, 255, 255, 0, 255, 255, 255, 255])].map(Math.round)).toEqual([0, 255])
    const flat = lookAt(new Float32Array(100).fill(40))
    expect(flat.high).toBeGreaterThan(flat.low)
    expect([...toLevels(new Float32Array(3).fill(40), 3, flat)].every(l => l >= 0 && l <= 15)).toBe(true)
  })

  it('puts dark ink on nothing on paper, so a diagram made for a white page can be read', () => {
    const picture = (ink: number, share: number) => { const px = new Uint8ClampedArray(400); for (let i = 0; i < share; i++) px.set([ink, ink, ink, 255], i * 4); return px }
    expect(needsPaper(picture(0, 10))).toBe(true)
    expect(needsPaper(picture(240, 10))).toBe(false) // light ink shows as it is
    expect(needsPaper(picture(0, 100))).toBe(false) // a dark picture without see-through parts
    expect(needsPaper(picture(0, 0))).toBe(false)
    const grey = greys(picture(0, 10), true)
    const levels = toLevels(grey, 10, lookAt(grey))
    expect(levels[0]).toBe(15)
    expect(levels[50]).toBe(0)
  })
  it('uses only the 16 levels the glasses have, dithered for a photo', async () => {
    const shown = picture(1280, 800, photo)
    const tiles = await render(shown, { zoom: 1, part: 0 }, study(shown, 'auto'), 'k')
    const values = new Set(tiles.flatMap(t => [...t.png].filter((_, i) => i % 4 === 0)))
    expect([...values].every(v => v % 17 === 0)).toBe(true)
    expect(values.size).toBe(16)
  })

  it('draws a bright page as light content on nothing, and nothing around it', async () => {
    const shown = picture(200, 200, lightPage)
    const tiles = await render(shown, { zoom: 1, part: 0 }, study(shown, 'auto'), 'k')
    const level = (x: number, y: number) => {
      const tile = tiles.find(t => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h)!
      return tile.png[((y - tile.y) * tile.w + x - tile.x) * 4]
    }
    expect(level(VIEW_W / 2, VIEW_H / 2)).toBe(255)
    expect(level(VIEW_W / 2 - 100, 20)).toBe(0)
    expect(level(5, 5)).toBe(0)
  })

  it('does not light up the space around a dark picture that is swapped', async () => {
    const shown = picture(100, 1000, darkPage)
    const tiles = await render(shown, { zoom: 1, part: 0 }, study(shown, true), 'k')
    // 26 pixels wide, in the middle: lit there, dark at both sides of every row.
    const row = (t: (typeof tiles)[0]) => [...t.png].filter((_, i) => i % 4 === 0).slice(0, t.w)
    expect([row(tiles[0]).findIndex(Boolean), row(tiles[1]).findLastIndex(Boolean)]).toEqual([275, 12])
  })

  it('names empty pieces the same, so they need not be sent, and others by what they show', async () => {
    const corner = picture(1280, 800, (x, y) => (x < 0.2 && y < 0.2 ? [255, 255, 255] : [0, 0, 0]))
    const look = study(corner, 'auto')
    const tiles = await render(corner, { zoom: 1, part: 0 }, look, 'k')
    expect(tiles.map(t => t.key === BLANK)).toEqual([false, true, true, true])
    const closer = await render(corner, { zoom: 2, part: 0 }, look, 'k')
    expect(closer[0].key).not.toBe(tiles[0].key)
  })
})
