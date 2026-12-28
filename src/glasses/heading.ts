import latin from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?url'
import latinExt from '@fontsource/barlow/files/barlow-latin-ext-600-normal.woff2?url'
import { grayPng } from './pixels'
import { hashText } from './svgImage'

/**
 * The strip at the top of every screen. The glasses have one typeface in one size, so the app draws this
 * strip itself, in Barlow (cut after highway signs: sturdy, open and narrow), and sends it as two pictures.
 * Only the strip is drawn: a picture takes a few hundred milliseconds to arrive, which suits a heading that
 * stays put, and would be slow under everything that moves when you swipe.
 *
 * Its one filled shape is the lamp. It is lit only while something waits on you.
 */
export const HEAD_H = 32
const HEAD_W = 576
const TILE_W = HEAD_W / 2

/** One thing in the strip. `title` is the screen's name, `lamp` what waits on you, `note` the rest, `quiet` the time. */
export interface HeadPart {
  text: string
  look: 'title' | 'lamp' | 'note' | 'quiet'
  icon?: 'run'
  /** Says the same in fewer letters. A note that has this is news: it is made short before it is left out, and the time goes before it. */
  short?: string
}
export interface Heading { left: HeadPart[]; right: HeadPart[] }

export interface HeadTile { key: string; x: number; y: number; w: number; h: number; png: Uint8Array }

/** Text size in pixels, and light from 0 to 255, for each look. */
const LOOKS = {
  title: { size: 25, light: 255 },
  lamp: { size: 20, light: 0 },
  note: { size: 21, light: 170 },
  quiet: { size: 21, light: 110 },
} as const
const GAP = 16
/** Space at both ends, so the strip lines up with the text below it. */
const MARGIN = 10
const ROOM = HEAD_W - 2 * MARGIN
const LAMP_PAD = 9
const ICON_W = 18
const BASELINE = 24
/** A title keeps at least this much of the strip; notes on its side go before it gets any narrower. */
const MIN_TITLE = 200

/** What a drawing needs from a canvas, so the layout can be checked without one. */
export interface Pen {
  width(text: string, size: number): number
  paint(placed: PlacedPart[], w: number, h: number): Uint8Array
}
export interface PlacedPart extends HeadPart { x: number; w: number; size: number; light: number }

const partWidth = (part: HeadPart, pen: Pen) =>
  pen.width(part.text, LOOKS[part.look].size) + (part.look === 'lamp' ? 2 * LAMP_PAD : 0) + (part.icon ? ICON_W : 0)

/** Cuts a text to `room` pixels, ending in `…`. */
function cut(text: string, size: number, room: number, pen: Pen): string {
  if (pen.width(text, size) <= room) return text
  const chars = [...text]
  let low = 0
  let high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (pen.width(`${chars.slice(0, mid).join('').trimEnd()}…`, size) <= room) low = mid
    else high = mid - 1
  }
  return `${chars.slice(0, low).join('').trimEnd()}…`
}

/** Where everything goes. The title gives way first, then the notes nearest the middle are left out, news last. */
export function placeHeading({ left, right }: Heading, pen: Pen): PlacedPart[] {
  let parts = left.filter(p => p.text)
  let ends = right.filter(p => p.text)
  const total = (list: HeadPart[]) => list.reduce((sum, p) => sum + partWidth(p, pen) + GAP, 0)
  const isTitle = (p: HeadPart) => p.look === 'title'
  const needed = () => total(parts.filter(p => !isTitle(p))) + total(ends) + (parts.some(isTitle) ? MIN_TITLE + GAP : 0)
  // The title and the lamp always stay.
  const drop = (list: HeadPart[], goes: (p: HeadPart) => boolean) => {
    const at = list.findLastIndex(goes)
    return at < 0 ? null : list.filter((_, i) => i !== at)
  }
  const isNote = (p: HeadPart) => p.look === 'note'
  const steps = [
    () => { const fewer = drop(parts, p => isNote(p) && !p.icon && !p.short); if (fewer) parts = fewer; return !!fewer },
    () => { const long = parts.find(p => p.short && p.text !== p.short); if (long) parts = parts.map(p => (p === long ? { ...p, text: p.short! } : p)); return !!long },
    () => { const fewer = parts.some(p => p.short) && drop(ends, p => p.look === 'quiet'); if (fewer) ends = fewer; return !!fewer },
    () => { const fewer = drop(parts, p => isNote(p) && !p.short) ?? drop(parts, isNote); if (fewer) parts = fewer; return !!fewer },
    () => { const fewer = drop(ends, isNote) ?? drop(ends, p => p.look === 'quiet'); if (fewer) ends = fewer; return !!fewer },
  ]
  while (needed() > ROOM + GAP && steps.some(step => step())) { /* until it fits */ }
  const placed: PlacedPart[] = []
  const put = (part: HeadPart, x: number, w: number) => placed.push({ ...part, x: Math.round(x), w: Math.round(w), ...LOOKS[part.look] })
  let edge = HEAD_W - MARGIN
  for (const part of [...ends].reverse()) {
    const w = partWidth(part, pen)
    edge -= w
    put(part, edge, w)
    // Digits differ in width. Room for the widest keeps what stands beside the time still as minutes pass.
    edge -= GAP + Math.max(0, partWidth({ ...part, text: part.text.replace(/\d/g, '0') }, pen) - w)
  }
  const rest = total(parts.filter(p => !isTitle(p)))
  let x = MARGIN
  for (const part of parts) {
    const text = isTitle(part) ? cut(part.text, LOOKS.title.size, edge - x - rest, pen) : part.text
    const w = partWidth({ ...part, text }, pen)
    put({ ...part, text }, x, w)
    x += w + GAP
  }
  return placed
}

/** The strip as plain words for the glasses' own typeface: what the lamp says keeps its star. */
export function headingText({ left, right }: Heading): { left: string; right: string } {
  const say = (parts: HeadPart[]) => parts.filter(p => p.text)
    .map(p => `${p.look === 'lamp' ? '★ ' : p.icon ? '▶ ' : ''}${p.text}`).join('   ')
  return { left: say(left), right: say(right) }
}

const FONT = 'Glasses Heading'
let ready: Promise<boolean> | null = null
let pen: Pen | null = null
let last: { key: string; tiles: HeadTile[] } | null = null

/** Loads the typeface once. False where there is no canvas or it will not load: headings are plain text then. */
export function loadHeadings(): Promise<boolean> {
  return ready ??= (async () => {
    if (typeof FontFace === 'undefined' || !document.fonts) return false
    const face = (url: string, unicodeRange: string) => new FontFace(FONT, `url(${url}) format("woff2")`, { weight: '600', unicodeRange }).load()
    // A failure to load the accented letters is not worth losing the typeface over.
    const more = face(latinExt, 'U+0100-02FF, U+1E00-1EFF, U+20A0-20CF').then(f => { document.fonts.add(f) }, () => {})
    document.fonts.add(await face(latin, 'U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122, U+2212'))
    await more
    pen = canvasPen()
    return pen !== null
  })().catch(() => false)
}

/** For tests: draws with this pen from now on, or with none. */
export function usePen(next: Pen | null) {
  pen = next
  last = null
}

function canvasPen(): Pen | null {
  const canvas = document.createElement('canvas')
  canvas.width = HEAD_W
  canvas.height = HEAD_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const font = (size: number) => `600 ${size}px "${FONT}", sans-serif`
  return {
    width(text, size) {
      ctx.font = font(size)
      return ctx.measureText(text).width
    },
    paint(placed, w, h) {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      for (const part of placed) {
        const grey = (n: number) => `rgb(${n},${n},${n})`
        let { x } = part
        if (part.look === 'lamp') {
          ctx.fillStyle = grey(255)
          ctx.beginPath()
          ctx.roundRect(x, 3, part.w, h - 6, 7)
          ctx.fill()
          x += LAMP_PAD
        }
        ctx.fillStyle = grey(part.light)
        if (part.icon) {
          ctx.beginPath()
          ctx.moveTo(x + 1, BASELINE - 14)
          ctx.lineTo(x + 13, BASELINE - 7)
          ctx.lineTo(x + 1, BASELINE)
          ctx.fill()
          x += ICON_W
        }
        ctx.font = font(part.size)
        ctx.fillText(part.text, x, part.look === 'lamp' ? BASELINE - 1 : BASELINE)
      }
      const { data } = ctx.getImageData(0, 0, w, h)
      // The glasses show 16 steps of light. Rounding here keeps the edges the same on every phone.
      return Uint8Array.from({ length: w * h }, (_, i) => Math.round(data[i * 4] / 17) * 17)
    },
  }
}

/** The strip as two pictures, or null when it cannot be drawn. A half that did not change keeps its key, so it is not sent again. */
export function drawHeading(heading: Heading): HeadTile[] | null {
  if (!pen) return null
  const key = JSON.stringify(heading)
  if (last?.key === key) return last.tiles
  const placed = placeHeading(heading, pen)
  const grey = pen.paint(placed, HEAD_W, HEAD_H)
  const tiles = [0, TILE_W].map((x): HeadTile => {
    const part = new Uint8Array(TILE_W * HEAD_H)
    for (let y = 0; y < HEAD_H; y++) part.set(grey.subarray(y * HEAD_W + x, y * HEAD_W + x + TILE_W), y * TILE_W)
    return { key: `head ${hashText(String.fromCharCode(...part))}`, x, y: 0, w: TILE_W, h: HEAD_H, png: grayPng(part, TILE_W, HEAD_H) }
  })
  last = { key, tiles }
  return tiles
}
