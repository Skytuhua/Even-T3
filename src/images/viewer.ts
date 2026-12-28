import { ImageError } from '../t3/assets'
import type { ThreadImage } from './find'
import { decode, parts, render, samePart, study, zooms, type Look, type Picture, type Tile, type View } from './raster'

/** Decoding and drawing, so tests can stand in for the browser's canvas. */
export interface Drawing {
  decode(blob: Blob): Promise<Picture>
  study(picture: Picture, invert: boolean | 'auto'): Look & { invert: boolean }
  render(picture: Picture, view: View, look: Look & { invert: boolean }, name: string): Promise<Tile[]>
}

interface Loaded { picture: Picture; look: Look & { invert: boolean } }

/** Pictures kept ready: the one on show and its neighbours. */
const KEEP = 4

/**
 * Looks through a thread's pictures on the glasses. It holds what is shown and what is still loading;
 * the controller draws `tiles` and `caption`, and is told through `changed` when they are new.
 */
export class ImageViewer {
  private images: ThreadImage[] = []
  private at = 0
  private view: View = { zoom: 1, part: 0 }
  private ready = new Map<string, Promise<Loaded>>()
  private shown: Loaded | null = null
  /** Bumped by every move, so a picture that arrives late is not drawn over a newer one. */
  private run = 0
  private closed = false
  private busy = false
  private drawn: Tile[] = []
  /** Why the picture can't be shown. */
  problem: string | null = null

  constructor(
    images: ThreadImage[],
    private readonly load: (image: ThreadImage) => Promise<Blob>,
    private readonly changed: () => void,
    /** `auto` swaps light and dark on bright pages only. */
    private readonly invert: 'auto' | false = 'auto',
    private readonly drawing: Drawing = { decode, study, render },
  ) {
    this.images = images
    this.at = images.length - 1
  }

  get image(): ThreadImage | undefined { return this.images[this.at] }
  get tiles(): Tile[] { return this.drawn }
  /** The picture itself, for the phone. */
  get shownPicture() { return this.shown && this.image ? { name: this.image.name, url: this.shown.picture.url } : null }
  get zoomed() { return this.view.zoom > 1 }

  /** One line under the picture: which one it is, and what a tap and a swipe do. */
  get caption(): { left: string; right: string } {
    const { image } = this
    if (!image) return { left: 'No pictures', right: '2x: back' }
    const many = this.images.length > 1
    const place = many ? `${this.at + 1}/${this.images.length}  ` : ''
    if (this.problem) return { left: `${place}${image.name}`, right: many ? 'swipe: more · tap: try again' : 'tap: try again' }
    if (this.busy && !this.shown) return { left: `${place}loading ${image.name}…`, right: '' }
    if (this.zoomed && this.shown) {
      const count = parts(this.shown.picture, this.view.zoom).length
      return { left: `${this.view.zoom}×  part ${this.view.part + 1}/${count}`, right: `swipe: move · tap: ${this.nextZoom() === 1 ? 'whole' : 'closer'}` }
    }
    return { left: `${place}${image.name}`, right: [many ? 'swipe: more' : '', this.nextZoom() > 1 ? 'tap: zoom' : ''].filter(Boolean).join(' · ') || '2x: back' }
  }

  start() { void this.show() }

  /** New pictures came in, or old ones went: stay on the one being looked at. */
  update(images: ThreadImage[]) {
    const key = this.image?.key
    if (images.length === this.images.length && images.every((image, i) => image.key === this.images[i].key)) return
    this.images = images
    const same = images.findIndex(image => image.key === key)
    if (same >= 0) { this.at = same; this.changed(); return }
    this.at = Math.max(0, Math.min(this.at, images.length - 1))
    this.reset()
    void this.show()
  }

  /** The next closer look, back to the whole picture after the closest. */
  tap() {
    if (this.problem) { this.forget(this.image); return void this.show() }
    if (!this.shown) return
    const zoom = this.nextZoom()
    if (zoom === this.view.zoom) return
    this.view = { zoom, part: samePart(this.shown.picture, this.view, zoom) }
    void this.show()
  }

  /** Moves around a zoomed picture, or goes to the next (1) or previous (-1) one. */
  swipe(by: 1 | -1) {
    if (this.zoomed && this.shown) {
      const part = Math.max(0, Math.min(parts(this.shown.picture, this.view.zoom).length - 1, this.view.part + by))
      if (part === this.view.part) return
      this.view = { ...this.view, part }
    } else {
      const next = Math.max(0, Math.min(this.images.length - 1, this.at + by))
      if (next === this.at) return
      this.at = next
      this.reset()
    }
    void this.show()
  }

  /** Swaps light and dark, for a picture the app judged wrongly. */
  swap() {
    if (!this.shown) return
    this.shown.look = this.drawing.study(this.shown.picture, !this.shown.look.invert)
    void this.show()
  }

  close() {
    this.closed = true
    this.run++
    for (const loaded of this.ready.values()) void loaded.then(l => l.picture.close(), () => {})
    this.ready.clear()
  }

  private nextZoom(): number {
    if (!this.shown) return 1
    const steps = zooms(this.shown.picture)
    return steps[(steps.indexOf(this.view.zoom) + 1) % steps.length]
  }

  private reset() {
    this.view = { zoom: 1, part: 0 }
    this.shown = null
    this.problem = null
  }

  private forget(image: ThreadImage | undefined) {
    if (!image) return
    const loaded = this.ready.get(image.key)
    this.ready.delete(image.key)
    void loaded?.then(l => l.picture.close(), () => {})
  }

  private fetch(image: ThreadImage): Promise<Loaded> {
    const known = this.ready.get(image.key)
    // Asked for again is used last, so it is the last to go.
    this.ready.delete(image.key)
    const loaded = known ?? this.load(image).then(async blob => {
      try {
        const picture = await this.drawing.decode(blob)
        return { picture, look: this.drawing.study(picture, this.invert) }
      } catch {
        throw new ImageError('unreadable', 'This phone can’t open that kind of picture.')
      }
    })
    this.ready.set(image.key, loaded)
    loaded.catch(() => { if (this.ready.get(image.key) === loaded) this.ready.delete(image.key) })
    for (const [key] of [...this.ready].slice(0, -KEEP)) this.forget(this.images.find(i => i.key === key) ?? { ...image, key })
    return loaded
  }

  private async show() {
    const run = ++this.run
    const { image } = this
    this.problem = null
    if (!image) { this.drawn = []; return this.changed() }
    this.busy = true
    this.changed()
    try {
      const loaded = await this.fetch(image)
      if (run !== this.run) return
      this.shown = loaded
      const tiles = await this.drawing.render(loaded.picture, this.view, loaded.look, image.key)
      if (run !== this.run) return
      this.drawn = tiles
    } catch (error) {
      if (run !== this.run) return
      this.shown = null
      this.drawn = []
      this.problem = error instanceof Error ? error.message : String(error)
    }
    this.busy = false
    this.changed()
    // Fetch the one a swipe goes to next, so it shows at once.
    const next = this.images[this.at - 1] ?? this.images[this.at + 1]
    if (!this.closed && !this.problem && next && !this.ready.has(next.key)) void this.fetch(next).catch(() => {})
  }
}
