import { afterEach, beforeEach, describe, expect, it } from 'vitest'
// @ts-expect-error pngjs ships no types
import { PNG } from 'pngjs'
import { drawHeading, HEAD_H, headingText, loadHeadings, placeHeading, usePen, type Heading, type Pen, type PlacedPart } from './heading'
import { listHeading } from './screens'

/** Every letter half as wide as it is tall; paints each part as a block of its light. */
const pen: Pen = {
  width: (text, size) => text.length * size * 0.5,
  paint(placed, w, h) {
    const pixels = new Uint8Array(w * h)
    for (const p of placed) for (let y = 0; y < h; y++) pixels.fill(p.light || 255, y * w + p.x, y * w + p.x + p.w)
    return pixels
  },
}
const EDGE = 10
const RIGHT = 576 - EDGE
const title = (text: string) => ({ text, look: 'title' as const })
const lamp = { text: '2 need you', look: 'lamp' as const }
const working = { text: '1 working', look: 'note' as const, icon: 'run' as const }
const time = { text: '9:41', look: 'quiet' as const }
const place = (heading: Heading) => placeHeading(heading, pen)
const texts = (parts: PlacedPart[]) => [...parts].sort((a, b) => a.x - b.x).map(p => p.text)
/** Nothing touches its neighbour or the edge of the screen. */
const fits = (parts: PlacedPart[]) => {
  const sorted = [...parts].sort((a, b) => a.x - b.x)
  expect(sorted[0].x).toBeGreaterThanOrEqual(EDGE)
  expect(sorted.at(-1)!.x + sorted.at(-1)!.w).toBeLessThanOrEqual(RIGHT + 1)
  sorted.slice(1).forEach((p, i) => expect(p.x - sorted[i].x - sorted[i].w).toBeGreaterThanOrEqual(8))
}

afterEach(() => { usePen(null) })

describe('the heading strip', () => {
  it('starts at the left edge and has the time at the right one', () => {
    const parts = place({ left: [lamp, working], right: [time] })
    expect(texts(parts)).toEqual(['2 need you', '1 working', '9:41'])
    expect(parts.find(p => p.look === 'lamp')!.x).toBe(EDGE)
    const clock = parts.find(p => p.look === 'quiet')!
    expect(clock.x + clock.w).toBe(RIGHT)
    fits(parts)
  })
  it('makes the lamp the one lit shape, and the time the dimmest', () => {
    const light = Object.fromEntries(place({ left: [title('Usage'), lamp, working], right: [time] }).map(p => [p.look, p.light]))
    expect(light.lamp).toBe(0) // dark letters on a lit shape
    expect(light.title).toBeGreaterThan(light.note)
    expect(light.note).toBeGreaterThan(light.quiet)
  })
  it('cuts a long title, and keeps what needs you and the time', () => {
    const parts = place({ left: [title('Migrate the billing service to the second version of the API')], right: [lamp, time] })
    expect(texts(parts)).toEqual([expect.stringMatching(/^Migrate the bill.*…$/), '2 need you', '9:41'])
    fits(parts)
  })
  it('leaves out notes, then the time, before the title or the lamp', () => {
    const wide = { text: 'the office computer offline', look: 'note' as const }
    const notes = place({ left: [title('Scheduled tasks and more'), lamp, wide, working], right: [time] })
    expect(texts(notes)).not.toContain('the office computer offline')
    expect(texts(notes)).toEqual(expect.arrayContaining(['2 need you', '9:41']))
    fits(notes)
    const crowded = place({ left: [title('Pick a charting library')], right: [{ text: 'answered by voice, question 2 of 3', look: 'quiet' }, time] })
    expect(crowded.some(p => p.look === 'title')).toBe(true)
    fits(crowded)
  })
  it('keeps a computer that is out of reach: first in fewer letters, then instead of the time', () => {
    const list = (label: string, extra: string[], ask = 1) => listHeading(
      [...Array.from({ length: ask }, () => ({ status: 'waiting', needsInput: true })), { status: 'running' }] as never,
      [{ label, connected: false }, { label: 'x', connected: true }], { time: '10:41 AM', extra })
    const texts = (heading: ReturnType<typeof listHeading>) => placeHeading(heading, pen).map(p => p.text)
    expect(texts(list('Mac', []))).toContain('Mac offline')
    for (const label of ['MacBook Pro', 'my-macbook-pro.local', "Finley's extraordinarily long computer name"]) {
      const shown = texts(list(label, ['$42.18 today']))
      expect(shown.some(text => /offline$/.test(text))).toBe(true)
      expect(shown).toContain('1 needs you')
      expect(shown).toContain('1 working')
    }
  })
  it('keeps everything beside the time still as the minutes pass', () => {
    // As in the typeface, a 1 is narrower than the other digits.
    const uneven: Pen = { ...pen, width: (text, size) => [...text].reduce((w, c) => w + (c === '1' ? 0.3 : 0.5) * size, 0) }
    const at = (text: string) => placeHeading({ left: [title('Pick a charting library')], right: [lamp, { ...time, text }] }, uneven)
    const before = at('9:41')
    const after = at('9:55')
    expect(after.find(p => p.look === 'lamp')!.x).toBe(before.find(p => p.look === 'lamp')!.x)
    for (const parts of [before, after]) expect(parts.find(p => p.look === 'quiet')).toSatisfy((p: PlacedPart) => Math.abs(p.x + p.w - RIGHT) <= 1)
  })
  it('leaves nothing empty in it', () => {
    expect(place({ left: [title('')], right: [{ ...time, text: '' }] })).toEqual([])
  })
  it('says the same in words where it cannot be drawn', () => {
    expect(headingText({ left: [lamp, working], right: [time] })).toEqual({ left: '★ 2 need you   ▶ 1 working', right: '9:41' })
    expect(headingText({ left: [title('Usage'), { ...working, text: '' }], right: [] })).toEqual({ left: 'Usage', right: '' })
  })
})

describe('the drawn strip', () => {
  beforeEach(() => { usePen(pen) })
  const heading: Heading = { left: [title('Usage')], right: [time] }

  it('comes as two pictures side by side that fill the width', () => {
    const tiles = drawHeading(heading)!
    expect(tiles.map(t => [t.x, t.y, t.w, t.h])).toEqual([[0, 0, 288, HEAD_H], [288, 0, 288, HEAD_H]])
    const [left, right] = tiles.map(t => PNG.sync.read(Buffer.from(t.png)))
    const lit = (image: { width: number; data: Uint8Array }, x: number) => image.data[(10 * image.width + x) * 4]
    expect([lit(left, EDGE), lit(left, 200)]).toEqual([255, 0])
    expect(lit(right, 288 - EDGE - 2)).toBeGreaterThan(0)
  })
  it('keeps the half that did not change, so a new minute sends one small picture', () => {
    const before = drawHeading(heading)!
    const after = drawHeading({ ...heading, right: [{ ...time, text: '10:41' }] })!
    expect(after[0].key).toBe(before[0].key)
    expect(after[1].key).not.toBe(before[1].key)
    expect(drawHeading(heading)!.map(t => t.key)).toEqual(before.map(t => t.key))
  })
  it('is left to the glasses\' own letters without a canvas', async () => {
    usePen(null)
    expect(drawHeading(heading)).toBeNull()
    expect(await loadHeadings()).toBe(false)
  })
})
