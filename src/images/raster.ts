/**
 * Turns a picture into what the glasses can show: 16 levels of green light, where black is see-through,
 * sent as four pieces of at most 288 × 144.
 */

/** The space for a picture: the whole display, above one row for its name. */
export const VIEW_W = 576
export const VIEW_H = 260
const TILE_W = VIEW_W / 2
const TILE_H = VIEW_H / 2
export const TILES = [[0, 0], [TILE_W, 0], [0, TILE_H], [TILE_W, TILE_H]].map(([x, y]) => ({ x, y, w: TILE_W, h: TILE_H }))
/** The key of an empty tile. Nothing needs sending for one on a new page. */
export const BLANK = 'blank'

/** How far apart steps are when moving around a zoomed picture, so a line cut at the edge shows whole next. */
const OVERLAP = 48
/** Never drawn larger than this many times its own size: it would only be blocky. */
const MAX_SCALE = 3
const LEVELS = 16
/**
 * A level is an amount of light, while a picture's shades are spaced by eye, so they are bent to match:
 * without this pale greys glow. Pages get a gentler curve, to keep thin grey text readable.
 */
const PHOTO_CURVE = 2.2
const PAGE_CURVE = 1.6
/** A shade this far above the background of a page still shows, if only as the faintest light. */
const FAINT = 0.03

export interface Size { w: number; h: number }
/** A step while looking around a zoomed picture. */
export interface View { zoom: number; part: number }
export interface Tile { key: string; x: number; y: number; w: number; h: number; png: Uint8Array }

/** The scale that shows the whole picture. */
export const fitScale = ({ w, h }: Size) => Math.min(VIEW_W / w, VIEW_H / h, MAX_SCALE)

/** Zoom steps worth having for a picture, 1 being the whole of it: each doubles until it is at full size. */
export function zooms(size: Size): number[] {
  const fit = fitScale(size)
  const steps = [1]
  // One step past full size is still useful for small text; beyond that nothing new appears.
  while (steps.length < 5 && fit * steps.at(-1)! < 1) steps.push(steps.at(-1)! * 2)
  if (steps.length === 1 && fit * 2 <= MAX_SCALE) steps.push(2)
  return steps
}

/** Starting points along one side, evenly spread so the first and last parts reach the edges. */
function starts(total: number, view: number): number[] {
  if (total <= view) return [Math.round((total - view) / 2)]
  const count = Math.ceil((total - OVERLAP) / (view - OVERLAP))
  return Array.from({ length: count }, (_, i) => Math.round((i * (total - view)) / (count - 1)))
}

/** Where the display sits on the scaled picture for each part, in reading order. Negative when the picture is smaller. */
export function parts(size: Size, zoom: number): Array<{ x: number; y: number }> {
  const scale = fitScale(size) * zoom
  const across = starts(Math.round(size.w * scale), VIEW_W)
  return starts(Math.round(size.h * scale), VIEW_H).flatMap(y => across.map(x => ({ x, y })))
}

/** The part nearest the same spot at another zoom. From the whole picture that is the top left, where reading starts. */
export function samePart(size: Size, from: View, zoom: number): number {
  const at = parts(size, from.zoom)[from.part]
  if (!at || from.zoom === 1) return 0
  const ratio = zoom / from.zoom
  const target = { x: (at.x + VIEW_W / 2) * ratio, y: (at.y + VIEW_H / 2) * ratio }
  const distance = (p: { x: number; y: number }) => (p.x + VIEW_W / 2 - target.x) ** 2 + (p.y + VIEW_H / 2 - target.y) ** 2
  const all = parts(size, zoom)
  return all.reduce((best, p, i) => (distance(p) < distance(all[best]) ? i : best), 0)
}

/** What kind of picture it is, from a small copy of it: decides how it is made readable. */
export interface Look {
  /** Many shades, like a photo, rather than a few flat colours, like a screenshot. */
  photo: boolean
  /** Mostly light, so it would glare and hide the room. */
  bright: boolean
  /** The darkest and lightest shades that matter, 0 to 255. */
  low: number
  high: number
}

const brightness = (rgba: ArrayLike<number>, p: number) => 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]

/** It is drawn in dark ink with nothing behind it, as diagrams for a white page are: it needs that page. */
export function needsPaper(rgba: ArrayLike<number>): boolean {
  let ink = 0
  let light = 0
  for (let p = 0; p < rgba.length; p += 4) { ink += rgba[p + 3] / 255; light += brightness(rgba, p) * (rgba[p + 3] / 255) }
  return ink > 0 && ink < (rgba.length / 4) * 0.95 && light / ink < 100
}

/** Brightness of each pixel, 0 to 255, on black where the picture is see-through, or on white `paper`. */
export function greys(rgba: ArrayLike<number>, paper = false): Float32Array {
  const out = new Float32Array(rgba.length / 4)
  for (let i = 0; i < out.length; i++) {
    const seen = rgba[i * 4 + 3] / 255
    out[i] = brightness(rgba, i * 4) * seen + (paper ? 255 * (1 - seen) : 0)
  }
  return out
}

/** `invert` turns the picture's lights and darks around first. */
export function lookAt(grey: Float32Array, invert: boolean | 'auto' = 'auto'): Look & { invert: boolean } {
  const bins = new Uint32Array(256)
  let sum = 0
  for (const g of grey) { bins[Math.round(g)]++; sum += g }
  // Shades with a real share of the picture: a page has a handful, a photo has them all over.
  const shades = Array.from({ length: 64 }, (_, i) => bins[i * 4] + bins[i * 4 + 1] + bins[i * 4 + 2] + bins[i * 4 + 3])
  const photo = shades.filter(n => n > grey.length * 0.004).length > 28
  const bright = !photo && sum / grey.length > 128
  const flip = invert === 'auto' ? bright : invert
  const shade = (i: number) => bins[flip ? 255 - i : i]
  const reach = (share: number) => {
    let seen = 0
    for (let i = 0; i < 256; i++) { seen += shade(i); if (seen > grey.length * share) return i }
    return 255
  }
  let low = reach(0.005)
  if (!photo) {
    // The background of a page or an app becomes fully see-through, so only its content is lit.
    let common = 0
    for (let i = 0; i < 256; i++) if (shade(i) > shade(common)) common = i
    if (common < 90) low = Math.max(low, Math.min(common + 4, 90))
  }
  return { photo, bright, low, high: Math.max(low + 64, reach(0.995)), invert: flip }
}

/** 4 × 4 ordered pattern. Unlike error diffusion it stays still from tile to tile. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(n => (n + 0.5) / 16 - 0.5)

/** The glasses' 16 levels (0 to 15) for part of a picture; `x`, `y` place it on the pattern. */
export function toLevels(grey: Float32Array, w: number, { photo, low, high, invert }: Pick<Look, 'photo' | 'low' | 'high'> & { invert: boolean }): Uint8Array {
  const out = new Uint8Array(grey.length)
  for (let i = 0; i < grey.length; i++) {
    const g = invert ? 255 - grey[i] : grey[i]
    const v = Math.max(0, Math.min(1, (g - low) / (high - low)))
    const step = photo ? v ** PHOTO_CURVE * (LEVELS - 1) + BAYER[(Math.floor(i / w) % 4) * 4 + ((i % w) % 4)] : v ** PAGE_CURVE * (LEVELS - 1)
    out[i] = Math.max(!photo && v > FAINT ? 1 : 0, Math.min(LEVELS - 1, Math.round(step)))
  }
  return out
}

/** A picture ready to be drawn. */
export interface Picture extends Size { image: CanvasImageSource; /** Its address on this phone, until closed. */ url: string; close(): void }

/** Decodes with an image element: it reads every format the phone can, and runs nothing in an SVG. */
export async function decode(blob: Blob): Promise<Picture> {
  const url = URL.createObjectURL(blob)
  const image = new Image()
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('decode'))
      image.src = url
    })
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
  // An SVG without a size of its own says 0.
  return { image, url, w: image.naturalWidth || VIEW_W, h: image.naturalHeight || VIEW_H, close: () => URL.revokeObjectURL(url) }
}

function canvas(w: number, h: number) {
  const element = document.createElement('canvas')
  element.width = w
  element.height = h
  const ctx = element.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas')
  ctx.imageSmoothingQuality = 'high'
  return { element, ctx }
}

const SAMPLE = 160

/** Looks at a small copy of the picture. */
export function study({ image, w, h }: Picture, invert: boolean | 'auto') {
  const scale = Math.min(1, SAMPLE / Math.max(w, h))
  const sw = Math.max(1, Math.round(w * scale))
  const sh = Math.max(1, Math.round(h * scale))
  const { ctx } = canvas(sw, sh)
  ctx.drawImage(image, 0, 0, sw, sh)
  const { data } = ctx.getImageData(0, 0, sw, sh)
  const paper = needsPaper(data)
  return { ...lookAt(greys(data, paper), invert), paper }
}

/** Draws one view of a picture as four tiles. */
export async function render(picture: Picture, view: View, look: ReturnType<typeof study>, name: string): Promise<Tile[]> {
  const scale = fitScale(picture) * view.zoom
  const at = parts(picture, view.zoom)[view.part]
  const width = Math.max(1, Math.round(picture.w * scale))
  const height = Math.max(1, Math.round(picture.h * scale))
  const { ctx } = canvas(VIEW_W, VIEW_H)
  ctx.drawImage(picture.image, -at.x, -at.y, width, height)
  const levels = toLevels(greys(ctx.getImageData(0, 0, VIEW_W, VIEW_H).data, look.paper), VIEW_W, look)
  // Outside the picture stays see-through, also when its lights and darks are swapped.
  const inside = (x: number, y: number) => x >= -at.x && x < width - at.x && y >= -at.y && y < height - at.y
  return Promise.all(TILES.map(async (tile, t) => {
    const piece = canvas(tile.w, tile.h)
    const pixels = piece.ctx.createImageData(tile.w, tile.h)
    let lit = false
    for (let y = 0; y < tile.h; y++) {
      for (let x = 0; x < tile.w; x++) {
        const level = inside(tile.x + x, tile.y + y) ? levels[(tile.y + y) * VIEW_W + tile.x + x] : 0
        const p = (y * tile.w + x) * 4
        pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = level * 17
        pixels.data[p + 3] = 255
        lit ||= level > 0
      }
    }
    piece.ctx.putImageData(pixels, 0, 0)
    const blob = await new Promise<Blob | null>(resolve => piece.element.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('canvas')
    return { ...tile, key: lit ? `${name}#${view.zoom}#${view.part}#${look.invert}#${t}` : BLANK, png: new Uint8Array(await blob.arrayBuffer()) }
  }))
}
