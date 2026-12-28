import { vi } from 'vitest'

/** A picture for the fake canvas: its colour at each point, 0 to 1 across and down. */
export interface FakePicture { at(x: number, y: number): [r: number, g: number, b: number, a?: number] }

/** The parts of a 2D canvas the pictures use. `toBlob` gives the raw pixels, so tests can look at them. */
export function stubCanvas() {
  vi.stubGlobal('document', {
    createElement() {
      const element = { width: 0, height: 0, pixels: new Uint8ClampedArray(), getContext, toBlob: (done: (blob: Blob) => void) => done(new Blob([element.pixels.slice()])) }
      function getContext() {
        element.pixels = new Uint8ClampedArray(element.width * element.height * 4)
        const { width, height, pixels } = element
        return {
          drawImage(picture: FakePicture, dx: number, dy: number, dw: number, dh: number) {
            for (let y = Math.max(0, dy); y < Math.min(height, dy + dh); y++) {
              for (let x = Math.max(0, dx); x < Math.min(width, dx + dw); x++) {
                const [r, g, b, a = 255] = picture.at((x - dx + 0.5) / dw, (y - dy + 0.5) / dh)
                pixels.set([r, g, b, a], (y * width + x) * 4)
              }
            }
          },
          getImageData: () => ({ data: pixels }),
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: (image: { data: Uint8ClampedArray }) => pixels.set(image.data),
        }
      }
      return element
    },
  })
}

/** An image element that loads any blob as a light 1280 × 800 page. */
export function stubImage() {
  vi.stubGlobal('Image', class implements FakePicture {
    naturalWidth = 1280
    naturalHeight = 800
    onload?: () => void
    set src(url: string) { void url; queueMicrotask(() => this.onload?.()) }
    at(x: number, y: number): [number, number, number] { return x > 0.4 && x < 0.6 && y > 0.4 && y < 0.6 ? [0, 0, 0] : [255, 255, 255] }
  })
}
